import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { AdminPaymentsService } from './admin-payments.service';
import { ListQueryDto } from './dto/list-query.dto';

@ApiTags('admin-payments')
@AdminOnly()
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly adminPaymentsService: AdminPaymentsService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminPaymentsService.findAll(query);
  }
}
