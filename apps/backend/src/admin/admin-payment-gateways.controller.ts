import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminPaymentGatewaysService } from './admin-payment-gateways.service';
import { ResolveDepositReviewDto } from './dto/resolve-deposit-review.dto';
import { SetGatewayActiveDto } from './dto/set-gateway-active.dto';
import { UpdateCryptomusConfigDto } from './dto/update-cryptomus-config.dto';

@ApiTags('admin-payment-gateways')
@AdminOnly()
@Controller('admin/payment-gateways')
export class AdminPaymentGatewaysController {
  constructor(private readonly service: AdminPaymentGatewaysService) {}

  @Get('cryptomus')
  getConfig() {
    return this.service.getConfig();
  }

  @Put('cryptomus')
  updateConfig(
    @CurrentUser() admin: JwtPayload,
    @Body() dto: UpdateCryptomusConfigDto,
  ) {
    return this.service.updateConfig(admin.sub, dto);
  }

  @Post('cryptomus/test')
  testConnection(@CurrentUser() admin: JwtPayload) {
    return this.service.testConnection(admin.sub);
  }

  @Patch('cryptomus/active')
  setActive(
    @CurrentUser() admin: JwtPayload,
    @Body() dto: SetGatewayActiveDto,
  ) {
    return this.service.setActive(admin.sub, dto.isActive);
  }

  @Get('reviews')
  listReviews() {
    return this.service.listReviews();
  }

  @Patch('reviews/:id')
  resolveReview(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: ResolveDepositReviewDto,
  ) {
    return this.service.resolveReview(admin.sub, id, dto);
  }
}
