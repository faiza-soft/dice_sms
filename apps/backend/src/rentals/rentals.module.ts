import { Module } from '@nestjs/common';
import { ProviderModule } from '../provider/provider.module';
import { QueueModule } from '../queue/queue.module';
import { RentalPollingProcessor } from './processors/rental-polling.processor';
import { RentalsController } from './rentals.controller';
import { RentalsService } from './rentals.service';

@Module({
  imports: [ProviderModule, QueueModule],
  controllers: [RentalsController],
  providers: [RentalsService, RentalPollingProcessor],
  exports: [RentalsService],
})
export class RentalsModule {}
