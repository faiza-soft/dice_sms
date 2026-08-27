import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { AdjustUserDto } from './dto/adjust-user.dto';
import { AdminUsersService } from './admin-users.service';
import { ListQueryDto } from './dto/list-query.dto';

@ApiTags('admin-users')
@AdminOnly()
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminUsersService.findAll(query);
  }

  @Patch(':id')
  adjust(@CurrentUser() admin: JwtPayload, @Param('id') id: string, @Body() dto: AdjustUserDto) {
    return this.adminUsersService.adjust(admin.sub, id, dto);
  }
}
