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
import { AdminFeaturesService } from './admin-features.service';
import { CreateFeatureDto } from './dto/create-feature.dto';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { UpdateFeatureDto } from './dto/update-feature.dto';

@ApiTags('admin-features')
@AdminOnly()
@Controller('admin/features')
export class AdminFeaturesController {
  constructor(private readonly adminFeaturesService: AdminFeaturesService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminFeaturesService.findAll(query);
  }

  @Post()
  create(@CurrentUser() admin: JwtPayload, @Body() dto: CreateFeatureDto) {
    return this.adminFeaturesService.create(admin.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateFeatureDto,
  ) {
    return this.adminFeaturesService.update(admin.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminFeaturesService.remove(admin.sub, id);
  }
}
