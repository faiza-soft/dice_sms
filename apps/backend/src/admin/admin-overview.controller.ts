import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { StaffOrAdmin } from '../auth/decorators/admin-only.decorator';
import { AdminOverviewService } from './admin-overview.service';

@ApiTags('admin-overview')
@StaffOrAdmin()
@Controller('admin/overview')
export class AdminOverviewController {
  constructor(private readonly adminOverviewService: AdminOverviewService) {}

  @Get()
  getStats() {
    return this.adminOverviewService.getStats();
  }

  @Get('trend')
  getTrend(@Query('days') days?: string) {
    return this.adminOverviewService.getTrend(Number(days) || 7);
  }
}
