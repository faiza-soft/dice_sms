import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { CreateRentalDto } from './dto/create-rental.dto';
import { SetAutoRenewDto } from './dto/set-auto-renew.dto';
import { RentalsService } from './rentals.service';

@ApiTags('rentals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('rentals')
export class RentalsController {
  constructor(private readonly rentalsService: RentalsService) {}

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateRentalDto) {
    return this.rentalsService.create(user.sub, dto);
  }

  @Get()
  findAll(@CurrentUser() user: JwtPayload) {
    return this.rentalsService.findAllForUser(user.sub);
  }

  @Get('history')
  findHistory(@CurrentUser() user: JwtPayload, @Query() query: ListQueryDto) {
    return this.rentalsService.findHistoryForUser(user.sub, query);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.rentalsService.cancel(user.sub, id);
  }

  @Post(':id/finish')
  finish(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.rentalsService.finish(user.sub, id);
  }

  @Post(':id/resend')
  resend(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.rentalsService.resend(user.sub, id);
  }

  @Patch(':id/auto-renew')
  setAutoRenew(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: SetAutoRenewDto,
  ) {
    return this.rentalsService.setAutoRenew(user.sub, id, dto.enabled);
  }
}
