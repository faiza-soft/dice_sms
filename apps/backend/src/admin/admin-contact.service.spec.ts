import { NotFoundException } from '@nestjs/common';
import { AdminContactService } from './admin-contact.service';

/**
 * Covers the two things worth a real test here: a reply actually sends the
 * email before recording anything (a failed send must not be recorded as
 * "replied"), and replying to an unknown id fails loudly instead of
 * silently no-op'ing. findAll's plain Prisma pass-through mirrors every
 * other admin list service and isn't separately covered, same as those.
 */
describe('AdminContactService', () => {
  let prisma: any;
  let mail: any;
  let audit: any;
  let service: AdminContactService;

  beforeEach(() => {
    prisma = {
      contactMessage: {
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
    mail = { sendMail: jest.fn().mockResolvedValue(undefined) };
    audit = { log: jest.fn() };
    service = new AdminContactService(prisma, mail, audit);
  });

  describe('reply', () => {
    it('throws NotFoundException for an unknown message id', async () => {
      prisma.contactMessage.findUnique.mockResolvedValue(null);

      await expect(
        service.reply('admin-1', 'msg-1', { reply: 'Hi there' }),
      ).rejects.toThrow(NotFoundException);
      expect(mail.sendMail).not.toHaveBeenCalled();
      expect(prisma.contactMessage.update).not.toHaveBeenCalled();
    });

    it('sends the reply email to the original sender, then records it', async () => {
      prisma.contactMessage.findUnique.mockResolvedValue({
        id: 'msg-1',
        email: 'visitor@example.com',
        message: 'Original question',
      });
      prisma.contactMessage.update.mockResolvedValue({
        id: 'msg-1',
        adminReply: 'Hi there',
      });

      await service.reply('admin-1', 'msg-1', { reply: 'Hi there' });

      expect(mail.sendMail).toHaveBeenCalledWith(
        'visitor@example.com',
        expect.any(String),
        expect.stringContaining('Hi there'),
      );
      expect(prisma.contactMessage.update).toHaveBeenCalledWith({
        where: { id: 'msg-1' },
        data: expect.objectContaining({
          adminReply: 'Hi there',
          repliedByAdminId: 'admin-1',
          repliedAt: expect.any(Date),
        }),
      });
      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'contact.reply',
        'msg-1',
        expect.objectContaining({ email: 'visitor@example.com' }),
      );
    });

    it('does not record the reply if sending the email fails', async () => {
      prisma.contactMessage.findUnique.mockResolvedValue({
        id: 'msg-1',
        email: 'visitor@example.com',
        message: 'Original question',
      });
      mail.sendMail.mockRejectedValue(new Error('mail provider down'));

      await expect(
        service.reply('admin-1', 'msg-1', { reply: 'Hi there' }),
      ).rejects.toThrow('mail provider down');
      expect(prisma.contactMessage.update).not.toHaveBeenCalled();
    });
  });
});
