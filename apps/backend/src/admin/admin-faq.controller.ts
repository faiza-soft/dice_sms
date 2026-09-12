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
import { AdminFaqService } from './admin-faq.service';
import { CreateFaqItemDto } from './dto/create-faq-item.dto';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { UpdateFaqItemDto } from './dto/update-faq-item.dto';

@ApiTags('admin-faq')
@AdminOnly()
@Controller('admin/faq')
export class AdminFaqController {
  constructor(private readonly adminFaqService: AdminFaqService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminFaqService.findAll(query);
  }

  @Post()
  create(@CurrentUser() admin: JwtPayload, @Body() dto: CreateFaqItemDto) {
    return this.adminFaqService.create(admin.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateFaqItemDto,
  ) {
    return this.adminFaqService.update(admin.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminFaqService.remove(admin.sub, id);
  }
}
