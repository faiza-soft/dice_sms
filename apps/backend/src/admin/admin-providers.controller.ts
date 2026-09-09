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
import type { JwtPayload } from '../auth/auth.service';
import { AdminProvidersService } from './admin-providers.service';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';

@ApiTags('admin-providers')
@AdminOnly()
@Controller('admin/providers')
export class AdminProvidersController {
  constructor(private readonly adminProvidersService: AdminProvidersService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminProvidersService.findAll(query);
  }

  @Get('available-names')
  getAvailableProviderNames() {
    return this.adminProvidersService.getAvailableProviderNames();
  }

  @Get(':id/catalog')
  getCatalog(@Param('id') id: string) {
    return this.adminProvidersService.getCatalog(id);
  }

  @Post(':id/verify-health')
  verifyHealth(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminProvidersService.verifyHealth(admin.sub, id);
  }

  @Post()
  create(@CurrentUser() admin: JwtPayload, @Body() dto: CreateProviderDto) {
    return this.adminProvidersService.create(admin.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateProviderDto,
  ) {
    return this.adminProvidersService.update(admin.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminProvidersService.delete(admin.sub, id);
  }
}
