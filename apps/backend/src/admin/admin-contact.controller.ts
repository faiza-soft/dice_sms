import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminContactService } from './admin-contact.service';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { ReplyContactMessageDto } from './dto/reply-contact-message.dto';

@ApiTags('admin-contact')
@AdminOnly()
@Controller('admin/contact-messages')
export class AdminContactController {
  constructor(private readonly adminContactService: AdminContactService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminContactService.findAll(query);
  }

  @Post(':id/reply')
  reply(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: ReplyContactMessageDto,
  ) {
    return this.adminContactService.reply(admin.sub, id, dto);
  }
}
