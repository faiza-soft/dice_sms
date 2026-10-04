import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminServicesService } from './admin-services.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { SetProviderCostDto } from './dto/set-provider-cost.dto';
import { ServicePricingService } from './service-pricing.service';

@ApiTags('admin-services')
@AdminOnly()
@Controller('admin/services')
export class AdminServicesController {
  constructor(
    private readonly adminServicesService: AdminServicesService,
    private readonly servicePricing: ServicePricingService,
  ) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminServicesService.findAll(query);
  }

  @Post()
  create(@CurrentUser() admin: JwtPayload, @Body() dto: CreateServiceDto) {
    return this.adminServicesService.create(admin.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.adminServicesService.update(admin.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminServicesService.delete(admin.sub, id);
  }

  /** Sets one provider's cost; the sell price follows (cost + margin). */
  @Patch(':id/provider-cost')
  setProviderCost(@Param('id') id: string, @Body() dto: SetProviderCostDto) {
    return this.servicePricing.setProviderCost(
      id,
      dto.providerAccountId,
      dto.providerCostCents,
    );
  }
}
