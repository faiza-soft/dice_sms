import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BannerService } from './banner.service';

/** Public — every page (public + client + admin) reads this on every load to render the site-wide banner. */
@ApiTags('banner')
@Controller('banner')
export class BannerController {
  constructor(private readonly bannerService: BannerService) {}

  @Get()
  getBanner() {
    return this.bannerService.getPublicBanner();
  }
}
