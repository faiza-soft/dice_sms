import { Controller, Get, Header, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { StaffOrAdmin } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { AdminPaymentsService } from './admin-payments.service';
import { ListQueryDto } from '../common/dto/list-query.dto';

@ApiTags('admin-payments')
@StaffOrAdmin()
@Controller('admin/payments')
export class AdminPaymentsController {
  constructor(private readonly adminPaymentsService: AdminPaymentsService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminPaymentsService.findAll(query);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="payments.csv"')
  export(@Query() query: ListQueryDto) {
    return this.adminPaymentsService.exportCsv(query);
  }

  @Post('rentals/:rentalId/refund')
  @Roles('admin')
  refundRental(
    @CurrentUser() admin: JwtPayload,
    @Param('rentalId') rentalId: string,
  ) {
    return this.adminPaymentsService.refundRental(admin.sub, rentalId);
  }
}
