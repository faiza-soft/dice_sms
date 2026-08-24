import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  log(adminId: string, action: string, target?: string, meta?: Record<string, unknown>) {
    return this.prisma.adminAuditLog.create({
      data: { adminId, action, target, meta: meta as Prisma.InputJsonValue },
    });
  }
}
