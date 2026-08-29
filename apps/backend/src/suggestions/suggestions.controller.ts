import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SuggestServiceDto } from './dto/suggest-service.dto';
import { SuggestionsService } from './suggestions.service';

/** Public — no auth required. Reviewed via /admin/suggestions (see admin-suggestions.*), never auto-applied. */
@ApiTags('suggestions')
@Controller('suggestions')
export class SuggestionsController {
  constructor(private readonly suggestionsService: SuggestionsService) {}

  @Post()
  create(@Body() dto: SuggestServiceDto) {
    return this.suggestionsService.create(dto);
  }
}
