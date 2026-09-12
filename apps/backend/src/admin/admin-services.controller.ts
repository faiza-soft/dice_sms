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
import { AdminServicesService } from './admin-services.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@ApiTags('admin-services')
@AdminOnly()
@Controller('admin/services')
export class AdminServicesController {
  constructor(private readonly adminServicesService: AdminServicesService) {}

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
}
