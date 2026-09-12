import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { StaffOrAdmin } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { AdjustUserDto } from './dto/adjust-user.dto';
import { AdminUsersService } from './admin-users.service';
import { ListQueryDto } from '../common/dto/list-query.dto';

@ApiTags('admin-users')
@StaffOrAdmin()
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminUsersService.findAll(query);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="users.csv"')
  export(@Query() query: ListQueryDto) {
    return this.adminUsersService.exportCsv(query);
  }

  @Patch(':id')
  @Roles('admin')
  adjust(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: AdjustUserDto,
  ) {
    return this.adminUsersService.adjust(admin.sub, id, dto);
  }
}
