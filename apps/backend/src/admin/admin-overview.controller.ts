import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { AdminOverviewService } from './admin-overview.service';

@ApiTags('admin-overview')
@AdminOnly()
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(private readonly adminOverviewService: AdminOverviewService) {}

  @Get()
  getStats() {
    return this.adminOverviewService.getStats();
  }
}
