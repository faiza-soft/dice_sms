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
import { GroupServicesDto } from './dto/group-services.dto';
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

  /**
   * Declared before the dynamic ':id' routes below (same convention as
   * services.controller.ts's own 'browse' route) so Nest/Express never
   * tries to match the literal "families" segment as an :id.
   */
  @Get('families')
  findAllFamilies() {
    return this.adminServicesService.findAllFamilies();
  }

  @Post('families')
  groupIntoFamily(
    @CurrentUser() admin: JwtPayload,
    @Body() dto: GroupServicesDto,
  ) {
    return this.adminServicesService.groupIntoFamily(admin.sub, dto);
  }

  /**
   * Bulk-groups every active, same-name duplicate on the whole catalog —
   * see autoGroupDuplicateActiveNames' own comment. ?dryRun=true computes
   * the same counts (plus a sample of the groups it would create) without
   * writing anything.
   */
  @Post('families/auto-group')
  autoGroupDuplicateActiveNames(
    @CurrentUser() admin: JwtPayload,
    @Query('dryRun') dryRun?: string,
  ) {
    return this.adminServicesService.autoGroupDuplicateActiveNames(
      admin.sub,
      dryRun === 'true',
    );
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

  /** Every sibling in this service's familyKey group, for the "Edit Service" modal's family-pricing section — see findFamily's own comment. */
  @Get(':id/family')
  findFamily(@Param('id') id: string) {
    return this.adminServicesService.findFamily(id);
  }

  /** Sets one provider's cost, fixed sell price and/or hidden flag; the service's price follows. */
  @Patch(':id/provider-cost')
  setProviderCost(@Param('id') id: string, @Body() dto: SetProviderCostDto) {
    return this.servicePricing.setProviderCost(
      id,
      dto.providerAccountId,
      dto.providerCostCents,
      dto.hiddenFromCustomers,
      dto.customPriceCents,
    );
  }

  /**
   * Recomputes every active service's price from its own cheapest active
   * provider — see resyncAllPrices' own comment for when this catches
   * drift syncSellPrice alone wouldn't. ?dryRun=true computes the same
   * counts (plus a sample of what would change) without writing anything.
   */
  @Post('resync-prices')
  resyncAllPrices(@Query('dryRun') dryRun?: string) {
    return this.servicePricing.resyncAllPrices(dryRun === 'true');
  }
}
