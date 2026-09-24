import { ConflictException, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AdminSettingsService } from './admin-settings.service';

/**
 * Covers grantAdmin()'s two paths (promote an existing account vs. create a
 * brand-new admin account directly with a password) and revokeAdmin()'s
 * self-protection guard.
 */
describe('AdminSettingsService', () => {
  let prisma: any;
  let audit: any;
  let service: AdminSettingsService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      siteSetting: { upsert: jest.fn() },
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    service = new AdminSettingsService(prisma, audit);
  });

  describe('listAdmins', () => {
    it('excludes soft-deleted admins (deleteAccount leaves role: admin in place)', async () => {
      await service.listAdmins();

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { role: 'admin', deletedAt: null } }),
      );
    });
  });

  describe('grantAdmin', () => {
    it('promotes an existing account to admin when no password is given', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        createdAt: new Date(),
      });

      await service.grantAdmin('admin-1', { email: 'a@example.com' });

      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: { role: 'admin' },
        }),
      );
      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'settings.admin.grant',
        'user-1',
        {
          email: 'a@example.com',
        },
      );
    });

    it('throws NotFoundException when no account exists and no password was given', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.grantAdmin('admin-1', { email: 'new@example.com' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates a brand-new, pre-verified admin account directly when a password is given for a new email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-2',
        email: 'new-admin@example.com',
        createdAt: new Date(),
      });

      await service.grantAdmin('admin-1', {
        email: 'new-admin@example.com',
        password: 'a-real-password',
      });

      expect(prisma.user.create).toHaveBeenCalledTimes(1);
      const createArgs = prisma.user.create.mock.calls[0][0];
      expect(createArgs.data.email).toBe('new-admin@example.com');
      expect(createArgs.data.role).toBe('admin');
      expect(createArgs.data.emailVerifiedAt).toBeInstanceOf(Date);
      // The stored value is a real argon2 hash, not the plaintext password.
      expect(createArgs.data.passwordHash).not.toBe('a-real-password');
      await expect(
        argon2.verify(createArgs.data.passwordHash, 'a-real-password'),
      ).resolves.toBe(true);
      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'settings.admin.create',
        'user-2',
        {
          email: 'new-admin@example.com',
        },
      );
    });

    it('rejects with ConflictException when a password is given for an email that already has an account', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
      });

      await expect(
        service.grantAdmin('admin-1', {
          email: 'a@example.com',
          password: 'whatever',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('updateAdmin', () => {
    it('throws BadRequestException when neither email nor password is given', async () => {
      await expect(
        service.updateAdmin('admin-1', 'user-2', {}),
      ).rejects.toThrow('Nothing to update');
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the target is not an admin (scoped to the admin team surface only)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        role: 'user',
        email: 'a@example.com',
      });

      await expect(
        service.updateAdmin('admin-1', 'user-2', { email: 'new@example.com' }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects when the new email is already used by a different account', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({
          id: 'user-2',
          role: 'admin',
          email: 'old@example.com',
        }) // target lookup
        .mockResolvedValueOnce({ id: 'user-3', email: 'taken@example.com' }); // conflict lookup

      await expect(
        service.updateAdmin('admin-1', 'user-2', {
          email: 'taken@example.com',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('updates only the email when no password is given, without touching tokenVersion', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce({
          id: 'user-2',
          role: 'admin',
          email: 'old@example.com',
        })
        .mockResolvedValueOnce(null); // no conflict
      prisma.user.update.mockResolvedValue({
        id: 'user-2',
        email: 'new@example.com',
        createdAt: new Date(),
      });

      await service.updateAdmin('admin-1', 'user-2', {
        email: 'new@example.com',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-2' },
        data: { email: 'new@example.com' },
        select: expect.anything(),
      });
    });

    it("hashes the new password and bumps tokenVersion (invalidating that admin's sessions) when a password is given", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        role: 'admin',
        email: 'a@example.com',
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-2',
        email: 'a@example.com',
        createdAt: new Date(),
      });

      await service.updateAdmin('admin-1', 'user-2', {
        password: 'a-new-password',
      });

      const updateArgs = prisma.user.update.mock.calls[0][0];
      expect(updateArgs.data.passwordHash).toBeDefined();
      expect(updateArgs.data.passwordHash).not.toBe('a-new-password');
      await expect(
        argon2.verify(updateArgs.data.passwordHash, 'a-new-password'),
      ).resolves.toBe(true);
      expect(updateArgs.data.tokenVersion).toEqual({ increment: 1 });
    });
  });

  describe('revokeAdmin', () => {
    it('refuses to let an admin revoke their own access', async () => {
      await expect(service.revokeAdmin('admin-1', 'admin-1')).rejects.toThrow(
        'You cannot remove your own admin access',
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for an unknown target', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.revokeAdmin('admin-1', 'ghost')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('demotes the target and bumps tokenVersion so an existing token stops working immediately', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        email: 'b@example.com',
      });
      prisma.user.update.mockResolvedValue({});
      prisma.user.findMany.mockResolvedValue([]);

      await service.revokeAdmin('admin-1', 'user-2');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-2' },
        data: { role: 'user', tokenVersion: { increment: 1 } },
      });
    });
  });
});
