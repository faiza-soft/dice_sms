import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { SetWebhookDto } from './dto/set-webhook.dto';
import { SetWebhookActiveDto } from './dto/set-webhook-active.dto';
import { WebhookDeliveryService } from './webhook-delivery.service';
import { WebhooksService } from './webhooks.service';

@ApiTags('webhooks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly delivery: WebhookDeliveryService,
  ) {}

  @Get('me')
  findMine(@CurrentUser() user: JwtPayload) {
    return this.webhooksService.findMine(user.sub);
  }

  /** Creates the webhook or replaces its URL — either way rotates the secret, returned once. */
  @Put('me')
  upsert(@CurrentUser() user: JwtPayload, @Body() dto: SetWebhookDto) {
    return this.webhooksService.upsert(user.sub, dto.url);
  }

  @Post('me/regenerate-secret')
  regenerateSecret(@CurrentUser() user: JwtPayload) {
    return this.webhooksService.regenerateSecret(user.sub);
  }

  @Patch('me')
  setActive(@CurrentUser() user: JwtPayload, @Body() dto: SetWebhookActiveDto) {
    return this.webhooksService.setActive(user.sub, dto.isActive);
  }

  @Delete('me')
  remove(@CurrentUser() user: JwtPayload) {
    return this.webhooksService.remove(user.sub);
  }

  /** Fires one real, signed delivery immediately (bypassing the queue) so the UI gets a pass/fail result in this same request. */
  @Post('me/test')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async test(@CurrentUser() user: JwtPayload) {
    const webhook = await this.webhooksService.findMineForDelivery(user.sub);
    if (!webhook) {
      throw new NotFoundException(
        'No active webhook configured — save a URL first',
      );
    }
    return this.delivery.deliver(webhook.url, webhook.secret, {
      event: 'test',
      message: 'This is a test event from DiceSMS.',
      timestamp: new Date().toISOString(),
    });
  }
}
