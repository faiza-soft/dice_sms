import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * $disconnect() here runs as part of Nest's own onModuleDestroy sweep —
 * triggered by main.ts's app.enableShutdownHooks() on SIGTERM/SIGINT, not
 * by a manual process.on('beforeExit') hook (an older Prisma+Nest pattern
 * this class used to carry as a same-named-but-different enableShutdownHooks()
 * method that nothing ever called — removed as dead code).
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
