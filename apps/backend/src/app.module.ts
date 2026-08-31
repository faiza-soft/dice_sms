import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AdminModule } from './admin/admin.module';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { BannerModule } from './banner/banner.module';
import { BlogModule } from './blog/blog.module';
import { EventsModule } from './events/events.module';
import { FaqModule } from './faq/faq.module';
import { FeaturesModule } from './features/features.module';
import { LegacyApiModule } from './legacy-api/legacy-api.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PagesModule } from './pages/pages.module';
import { PrismaModule } from './prisma/prisma.module';
import { RentalsModule } from './rentals/rentals.module';
import { SearchModule } from './search/search.module';
import { ServicesModule } from './services/services.module';
import { SuggestionsModule } from './suggestions/suggestions.module';
import { WalletModule } from './wallet/wallet.module';
import { WebhooksModule } from './webhooks/webhooks.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    EventsModule,
    AuthModule,
    RentalsModule,
    WalletModule,
    ServicesModule,
    BannerModule,
    BlogModule,
    FaqModule,
    FeaturesModule,
    PagesModule,
    AdminModule,
    LegacyApiModule,
    SuggestionsModule,
    WebhooksModule,
    SearchModule,
    NotificationsModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
