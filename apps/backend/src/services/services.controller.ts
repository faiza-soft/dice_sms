import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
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

  /** Real country options for the Rent Number modal's "Select Country" — see getCountryOptions' own comment for the "never invent" contract. */
  @Get(':code/countries')
  countries(@Param('code') code: string) {
    return this.servicesService.getCountryOptions(code);
  }
}
