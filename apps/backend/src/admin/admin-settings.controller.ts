import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminSettingsService } from './admin-settings.service';
import { GrantAdminDto } from './dto/grant-admin.dto';
import { UpdateAdminDto } from './dto/update-admin.dto';
import { UpdateSiteSettingsDto } from './dto/update-site-settings.dto';

@ApiTags('admin-settings')
@AdminOnly()
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly adminSettingsService: AdminSettingsService) {}

  @Get()
  getSettings() {
    return this.adminSettingsService.getSettings();
  }

  @Put('general')
  updateSettings(
    @CurrentUser() admin: JwtPayload,
    @Body() dto: UpdateSiteSettingsDto,
  ) {
    return this.adminSettingsService.updateSettings(admin.sub, dto);
  }

  @Post('admins')
  grantAdmin(@CurrentUser() admin: JwtPayload, @Body() dto: GrantAdminDto) {
    return this.adminSettingsService.grantAdmin(admin.sub, dto);
  }

  @Patch('admins/:id')
  updateAdmin(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateAdminDto,
  ) {
    return this.adminSettingsService.updateAdmin(admin.sub, id, dto);
  }

  @Delete('admins/:id')
  revokeAdmin(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminSettingsService.revokeAdmin(admin.sub, id);
  }
}
