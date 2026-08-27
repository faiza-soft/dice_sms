import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { AdminReferralsService } from './admin-referrals.service';
import { ListQueryDto } from './dto/list-query.dto';

/** Read-only — commissions credit automatically, there's no admin action here (matches admin-payments.*). */
@ApiTags('admin-referrals')
@AdminOnly()
@Controller('admin/referrals')
export class AdminReferralsController {
  constructor(private readonly adminReferralsService: AdminReferralsService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminReferralsService.findAll(query);
  }
}
