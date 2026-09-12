import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { AdminFraudService } from './admin-fraud.service';
import { ReviewFraudFlagDto } from './dto/review-fraud-flag.dto';

@ApiTags('admin-fraud')
@AdminOnly()
@Controller('admin/fraud')
export class AdminFraudController {
  constructor(private readonly adminFraudService: AdminFraudService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminFraudService.findAll(query);
  }

  @Patch(':id')
  review(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: ReviewFraudFlagDto,
  ) {
    return this.adminFraudService.review(admin.sub, id, dto);
  }
}
