import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RentalsModule } from '../rentals/rentals.module';
import { ServicesModule } from '../services/services.module';
import { LegacyApiController } from './legacy-api.controller';
import { ApiKeyGuard } from '../auth/guards/api-key.guard';

@Module({
  imports: [AuthModule, RentalsModule, ServicesModule],
  controllers: [LegacyApiController],
  providers: [ApiKeyGuard],
})
export class LegacyApiModule {}
