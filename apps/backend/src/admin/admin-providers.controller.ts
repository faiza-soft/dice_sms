import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { AdminProvidersService } from './admin-providers.service';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { SetProviderActiveDto } from './dto/set-provider-active.dto';

@ApiTags('admin-providers')
@AdminOnly()
@Controller('admin/providers')
export class AdminProvidersController {
  constructor(private readonly adminProvidersService: AdminProvidersService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminProvidersService.findAll(query);
  }

  @Get(':id/catalog')
  getCatalog(@Param('id') id: string) {
    return this.adminProvidersService.getCatalog(id);
  }

  @Patch(':id')
  setActive(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: SetProviderActiveDto,
  ) {
    return this.adminProvidersService.setActive(admin.sub, id, dto.isActive);
  }
}
