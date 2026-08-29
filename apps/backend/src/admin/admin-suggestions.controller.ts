import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.service';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { AdminSuggestionsService } from './admin-suggestions.service';
import { ReviewSuggestionDto } from './dto/review-suggestion.dto';

@ApiTags('admin-suggestions')
@AdminOnly()
@Controller('admin/suggestions')
export class AdminSuggestionsController {
  constructor(private readonly adminSuggestionsService: AdminSuggestionsService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminSuggestionsService.findAll(query);
  }

  @Patch(':id')
  review(@CurrentUser() admin: JwtPayload, @Param('id') id: string, @Body() dto: ReviewSuggestionDto) {
    return this.adminSuggestionsService.review(admin.sub, id, dto);
  }
}
