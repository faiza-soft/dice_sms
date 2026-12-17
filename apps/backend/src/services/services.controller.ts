import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-payload';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { ServicesService } from './services.service';

/** Public — the pricing page and the dashboard's rent-number dropdown both need this with no login. */
@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  findAll() {
    return this.servicesService.findAllActive();
  }

  /** The Services page's paginated, stats-enriched view — see findBrowse's own comment for why this is separate from GET /services. */
  @Get('browse')
  browse(@Query() query: ListQueryDto) {
    return this.servicesService.findBrowse(query);
  }

  /**
   * Single-service lookup by exact code — see findByCode's own comment.
   * Declared after the 'browse' literal route (and before the two-segment
   * ':code/countries' one below, which can't collide with it either way) so
   * Nest/Express tries the literal path first; a one-segment ':code' here
   * would otherwise also match "GET /services/browse" itself.
   */
  @Get(':code')
  findOne(@Param('code') code: string) {
    return this.servicesService.findByCode(code);
  }

  /** Real country options for the Rent Number modal's "Select Country" — see getCountryOptions' own comment for the "never invent" contract. */
  @Get(':code/countries')
  countries(@Param('code') code: string) {
    return this.servicesService.getCountryOptions(code);
  }

  /** Flat, unlabelled price-per-(service,provider) list for the Rent Number modal's "no state selected" branch — see getFamilyPriceOptions' own comment. */
  @Get(':code/price-options')
  @UseGuards(OptionalJwtAuthGuard)
  priceOptions(@Param('code') code: string, @CurrentUser() user?: JwtPayload) {
    return this.servicesService.getFamilyPriceOptions(code, user?.sub);
  }
}
