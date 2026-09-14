import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminTestimonialsService } from './admin-testimonials.service';
import { CreateTestimonialDto } from './dto/create-testimonial.dto';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { UpdateTestimonialDto } from './dto/update-testimonial.dto';

@ApiTags('admin-testimonials')
@AdminOnly()
@Controller('admin/testimonials')
export class AdminTestimonialsController {
  constructor(
    private readonly adminTestimonialsService: AdminTestimonialsService,
  ) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminTestimonialsService.findAll(query);
  }

  @Post()
  create(@CurrentUser() admin: JwtPayload, @Body() dto: CreateTestimonialDto) {
    return this.adminTestimonialsService.create(admin.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateTestimonialDto,
  ) {
    return this.adminTestimonialsService.update(admin.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminTestimonialsService.remove(admin.sub, id);
  }
}
