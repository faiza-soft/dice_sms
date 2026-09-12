import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { AdminPagesService } from './admin-pages.service';
import { UpdateStaticPageDto } from './dto/update-static-page.dto';

@ApiTags('admin-pages')
@AdminOnly()
@Controller('admin/pages')
export class AdminPagesController {
  constructor(private readonly adminPagesService: AdminPagesService) {}

  @Get()
  findAll() {
    return this.adminPagesService.findAll();
  }

  @Put(':slug')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('slug') slug: string,
    @Body() dto: UpdateStaticPageDto,
  ) {
    return this.adminPagesService.update(admin.sub, slug, dto);
  }
}
