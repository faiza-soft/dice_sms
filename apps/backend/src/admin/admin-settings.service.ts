import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { GrantAdminDto } from './dto/grant-admin.dto';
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
    return this.prisma.user.findMany({
      where: { role: 'admin' },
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
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      throw new NotFoundException(
        'No account found with that email — they need to sign up first',
      );
    }
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { role: 'admin' },
      select: ADMIN_SELECT,
    });
    await this.audit.log(adminId, 'settings.admin.grant', user.id, {
      email: user.email,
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
