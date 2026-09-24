import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AdminModule } from './admin/admin.module';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { BannerModule } from './banner/banner.module';
import { BlogModule } from './blog/blog.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';
import { ContactModule } from './contact/contact.module';
import { EventsModule } from './events/events.module';
import { FaqModule } from './faq/faq.module';
import { FeaturesModule } from './features/features.module';
import { LegacyApiModule } from './legacy-api/legacy-api.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PagesModule } from './pages/pages.module';
import { PrismaModule } from './prisma/prisma.module';
import { QueueModule } from './queue/queue.module';
import { RentalsModule } from './rentals/rentals.module';
import { SearchModule } from './search/search.module';
import { ServicesModule } from './services/services.module';
import { TestimonialsModule } from './testimonials/testimonials.module';
import { WalletModule } from './wallet/wallet.module';
import { WebhooksModule } from './webhooks/webhooks.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    // Redis-backed storage, not the in-memory default — every @Throttle()
    // below (signup, login, transfer, etc.) shares one counter across
    // however many backend containers are running. With the default
    // per-process storage, N replicas would each count independently and
    // the real-world limit on a security-sensitive route like signup would
    // silently become limit × N instead of the configured value.
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [{ ttl: 60_000, limit: 120 }],
        storage: new ThrottlerStorageRedisService(
          config.get<string>('REDIS_URL', 'redis://localhost:6379'),
        ),
      }),
    }),
    PrismaModule,
    EventsModule,
    // Registers the queues AppController's /health check pings for Redis
    // reachability — reuses the app's own existing BullMQ connection
    // instead of opening a separate ioredis client just for this.
    QueueModule,
    AuthModule,
    RentalsModule,
    WalletModule,
    ServicesModule,
    BannerModule,
    BlogModule,
    FaqModule,
    FeaturesModule,
    TestimonialsModule,
    PagesModule,
    AdminModule,
    LegacyApiModule,
    WebhooksModule,
    SearchModule,
    NotificationsModule,
    BookmarksModule,
    ContactModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
