import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { StaffOrAdmin } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminManualDepositsService } from './admin-manual-deposits.service';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { CreateManualDepositNetworkDto } from './dto/create-manual-deposit-network.dto';
import { UpdateManualDepositNetworkDto } from './dto/update-manual-deposit-network.dto';
import { ReviewManualDepositDto } from './dto/review-manual-deposit.dto';

/** Base guard is read-only StaffOrAdmin (listing both resources) — every mutating route below narrows to @Roles('admin') individually, matching AdminPaymentsController's own split. */
@ApiTags('admin-manual-deposits')
@StaffOrAdmin()
@Controller('admin')
export class AdminManualDepositsController {
  constructor(private readonly service: AdminManualDepositsService) {}

  @Get('manual-deposit-networks')
  listNetworks() {
    return this.service.listNetworks();
  }

  @Post('manual-deposit-networks')
  @Roles('admin')
  createNetwork(
    @CurrentUser() admin: JwtPayload,
    @Body() dto: CreateManualDepositNetworkDto,
  ) {
    return this.service.createNetwork(admin.sub, dto);
  }

  @Patch('manual-deposit-networks/:id')
  @Roles('admin')
  updateNetwork(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateManualDepositNetworkDto,
  ) {
    return this.service.updateNetwork(admin.sub, id, dto);
  }

  @Delete('manual-deposit-networks/:id')
  @Roles('admin')
  removeNetwork(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.service.removeNetwork(admin.sub, id);
  }

  @Post('manual-deposit-networks/upload-image')
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.service.uploadQrImage(file);
  }

  @Get('manual-deposits')
  listDeposits(@Query() query: ListQueryDto) {
    return this.service.listDeposits(query);
  }

  @Patch('manual-deposits/:id/review')
  @Roles('admin')
  review(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: ReviewManualDepositDto,
  ) {
    return this.service.review(admin.sub, id, dto);
  }
}
