import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BookmarksService } from './bookmarks.service';
import { AddBookmarkDto } from './dto/add-bookmark.dto';

/** Returns the caller's full bookmarked-service-code list after every mutation, so the frontend never needs a separate refetch. */
@ApiTags('bookmarks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookmarks')
export class BookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @Get()
  findAll(@CurrentUser() user: JwtPayload) {
    return this.bookmarksService.findForUser(user.sub);
  }

  @Post()
  add(@CurrentUser() user: JwtPayload, @Body() dto: AddBookmarkDto) {
    return this.bookmarksService.add(user.sub, dto.serviceCode);
  }

  @Delete(':serviceCode')
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('serviceCode') serviceCode: string,
  ) {
    return this.bookmarksService.remove(user.sub, serviceCode);
  }
}
