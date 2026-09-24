import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { generateReferralCode } from '../auth/auth.helpers';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { GrantAdminDto } from './dto/grant-admin.dto';
import { UpdateAdminDto } from './dto/update-admin.dto';
import { UpdateSiteSettingsDto } from './dto/update-site-settings.dto';

const SINGLETON_ID = 'singleton';

const ADMIN_SELECT = { id: true, email: true, createdAt: true } as const;

@Injectable()
export class AdminSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async getSettings() {
    const [settings, admins] = await Promise.all([
      this.prisma.siteSetting.upsert({
        where: { id: SINGLETON_ID },
        update: {},
        create: { id: SINGLETON_ID },
      }),
      this.listAdmins(),
    ]);
    return { ...settings, admins };
  }

  listAdmins() {
    // Soft-deleted (deleteAccount) leaves role: 'admin' in place — only
    // email/isBanned/deletedAt change — so this list would otherwise still
    // show a deactivated admin's tombstoned "deleted_<id>_<email>" row.
    return this.prisma.user.findMany({
      where: { role: 'admin', deletedAt: null },
      select: ADMIN_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  async updateSettings(adminId: string, dto: UpdateSiteSettingsDto) {
    const settings = await this.prisma.siteSetting.upsert({
      where: { id: SINGLETON_ID },
      update: dto,
      create: { id: SINGLETON_ID, ...dto },
    });
    await this.audit.log(adminId, 'settings.update', SINGLETON_ID, { ...dto });
    return settings;
  }

  async grantAdmin(adminId: string, dto: GrantAdminDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!existing) {
      // No account yet — dto.password creates one directly (skips signup);
      // omitting it keeps the original 404 (an admin must exist as a real
      // account before this can promote them).
      if (!dto.password) {
        throw new NotFoundException(
          'No account found with that email — they need to sign up first, or provide a password to create the admin account directly',
        );
      }
      const passwordHash = await argon2.hash(dto.password);
      const created = await this.prisma.user.create({
        data: {
          email: dto.email,
          passwordHash,
          referralCode: generateReferralCode(),
          role: 'admin',
          // Admin-created accounts skip the usual email-ownership proof —
          // the admin who typed this email in is already vouching for it.
          emailVerifiedAt: new Date(),
        },
        select: ADMIN_SELECT,
      });
      await this.audit.log(adminId, 'settings.admin.create', created.id, {
        email: created.email,
      });
      return created;
    }

    if (dto.password) {
      throw new ConflictException(
        'An account with this email already exists — omit the password to grant admin to the existing account instead',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: existing.id },
      data: { role: 'admin' },
      select: ADMIN_SELECT,
    });
    await this.audit.log(adminId, 'settings.admin.grant', existing.id, {
      email: existing.email,
    });
    return updated;
  }

  async updateAdmin(
    adminId: string,
    targetUserId: string,
    dto: UpdateAdminDto,
  ) {
    if (!dto.email && !dto.password) {
      throw new BadRequestException(
        'Nothing to update — provide email and/or password',
      );
    }
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    // Scoped to the admin team surface, not a general "edit any user" tool —
    // this only ever touches rows that are already admins.
    if (!target || target.role !== 'admin') {
      throw new NotFoundException('Admin not found');
    }

    if (dto.email && dto.email !== target.email) {
      const conflict = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (conflict && conflict.id !== targetUserId) {
        throw new ConflictException('Another account already uses that email');
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(dto.email && { email: dto.email }),
        ...(dto.password && {
          passwordHash: await argon2.hash(dto.password),
          // A password reset invalidates that admin's existing sessions —
          // same policy as SessionService.changePassword/resetPassword.
          tokenVersion: { increment: 1 },
        }),
      },
      select: ADMIN_SELECT,
    });
    await this.audit.log(adminId, 'settings.admin.update', targetUserId, {
      email: updated.email,
      emailChanged: !!dto.email,
      passwordChanged: !!dto.password,
    });
    return updated;
  }

  async revokeAdmin(adminId: string, targetUserId: string) {
    if (targetUserId === adminId) {
      throw new BadRequestException('You cannot remove your own admin access');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!user) throw new NotFoundException('User not found');

    // Unlike isBanned/deletedAt, role is baked into the JWT at issue time and
    // JwtStrategy never re-reads it from the DB — only tokenVersion, so
    // without this bump a revoked admin keeps working admin API access on
    // their existing token for up to its full 7-day lifetime.
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role: 'user', tokenVersion: { increment: 1 } },
    });
    await this.audit.log(adminId, 'settings.admin.revoke', targetUserId, {
      email: user.email,
    });
    return this.listAdmins();
  }
}
