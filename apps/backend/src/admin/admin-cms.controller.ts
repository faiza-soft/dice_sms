import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { AdminCmsService } from './admin-cms.service';
import { UpdateBannerDto } from './dto/update-banner.dto';

@ApiTags('admin-cms')
@AdminOnly()
@Controller('admin/cms')
export class AdminCmsController {
  constructor(private readonly adminCmsService: AdminCmsService) {}

  @Get('banner')
  getBanner() {
    return this.adminCmsService.getBanner();
  }

  @Put('banner')
  updateBanner(@CurrentUser() admin: JwtPayload, @Body() dto: UpdateBannerDto) {
    return this.adminCmsService.updateBanner(admin.sub, dto);
  }
}
