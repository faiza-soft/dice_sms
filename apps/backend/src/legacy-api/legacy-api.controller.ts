import {
  Controller,
  Get,
  Header,
  Logger,
  NotFoundException,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { User } from '@prisma/client';
import { CurrentApiUser } from '../auth/decorators/current-api-user.decorator';
import { ApiKeyGuard } from '../auth/guards/api-key.guard';
import { RentalsService } from '../rentals/rentals.service';
import { isRentalErrorCode, RentalErrorCode } from '../rentals/rental-error';
import { ServicesService } from '../services/services.service';
import { LegacyApiQueryDto } from './dto/legacy-api-query.dto';

/**
 * Drop-in sms-activate-compatible surface — see docs/REQUIREMENTS.md §4 and
 * docs/odoSMS_Presentation_Prompt.md Slide 17: automation scripts written
 * against sms-activate/DaisySMS should be able to point at this endpoint
 * (changing only the base URL and api_key) and keep working. This is a thin
 * translation layer over RentalsService/ServicesService — it owns no
 * business logic of its own, only response formatting.
 *
 * Deliberately excluded from Swagger: it's a stable, documented-elsewhere
 * legacy contract, not part of odoSMS's own evolving REST API surface.
 */
@ApiExcludeController()
@UseGuards(ApiKeyGuard)
@Controller('stubs/handler_api.php')
export class LegacyApiController {
  private readonly logger = new Logger(LegacyApiController.name);

  constructor(
    private readonly rentalsService: RentalsService,
    private readonly servicesService: ServicesService,
  ) {}

  // Tighter than the app-wide 120/min ThrottlerGuard default — getNumber
  // creates/charges a rental and setStatus can cancel one, both reachable
  // through this single dispatch method via `action`, so this endpoint had
  // no rate limit more specific than every other route in the app despite
  // gating a real spend/cancel action.
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get()
  @Header('Content-Type', 'text/plain')
  async handle(
    @CurrentApiUser() user: User,
    @Query() query: LegacyApiQueryDto,
  ) {
    switch (query.action) {
      case 'getBalance':
        return `ACCESS_BALANCE:${(user.balanceCents / 100).toFixed(2)}`;

      case 'getNumber':
        return this.getNumber(user, query);

      case 'getStatus':
        return this.getStatus(user, query);

      case 'setStatus':
        return this.setStatus(user, query);

      case 'getPrices':
        return this.getPrices();

      default:
        return 'BAD_ACTION';
    }
  }

  private async getNumber(user: User, query: LegacyApiQueryDto) {
    // A plain 'BAD_SERVICE' return, not a thrown HTTP exception — every
    // other error path on this endpoint is a 200 + plain-text body (the
    // sms-activate convention this mirrors), and a script parsing that body
    // shouldn't have to special-case the one param that happens to be
    // missing entirely vs. present-but-invalid (which already returns this
    // same string via mapRentalError below).
    if (!query.service) return 'BAD_SERVICE';

    try {
      const rental = await this.rentalsService.create(user.id, {
        serviceCode: query.service,
        areaCode: query.areas,
        carrier: query.carriers,
        // query.max_price is already a validated finite positive number by
        // this point (LegacyApiQueryDto's @IsNumber() @IsPositive()) — a
        // truthy check here would be wrong anyway (0 is falsy but already
        // rejected upstream), so this is an explicit presence check, not a
        // value check.
        maxPriceCents:
          query.max_price !== undefined
            ? Math.round(query.max_price * 100)
            : undefined,
      });
      return `ACCESS_NUMBER:${rental.id}:${rental.phoneNumber}`;
    } catch (err) {
      return this.mapRentalError(err);
    }
  }

  private async getStatus(user: User, query: LegacyApiQueryDto) {
    if (!query.id) return 'BAD_ID';
    const rental = await this.rentalsService.findOne(user.id, query.id);
    if (!rental) return 'BAD_ID';

    switch (rental.status) {
      case 'RECEIVED':
        return `STATUS_OK:${rental.code}`;
      case 'WAITING':
        return 'STATUS_WAIT_CODE';
      default:
        return 'STATUS_CANCEL';
    }
  }

  private async setStatus(user: User, query: LegacyApiQueryDto) {
    if (!query.id) return 'BAD_ID';

    // status=8 cancel, status=6 finish — mirrors the sms-activate convention.
    if (query.status === '8') {
      try {
        await this.rentalsService.cancel(user.id, query.id);
        return 'ACCESS_CANCEL';
      } catch (err) {
        // NotFoundException means the id isn't one of this user's rentals
        // at all — a real BAD_ID, not "already resolved" (a genuinely
        // different failure the old bare catch used to collapse together).
        return err instanceof NotFoundException ? 'BAD_ID' : 'ACCESS_READY';
      }
    }

    if (query.status === '6') {
      try {
        await this.rentalsService.finish(user.id, query.id);
        return 'ACCESS_ACTIVATION';
      } catch (err) {
        return err instanceof NotFoundException ? 'BAD_ID' : 'ACCESS_READY';
      }
    }

    return 'BAD_STATUS';
  }

  private async getPrices() {
    const services = await this.servicesService.findAllActive();
    // Sent as a JSON string under the handler's shared text/plain header —
    // sms-activate-compatible clients JSON.parse() this response regardless
    // of the declared content type, matching the documented convention in
    // docs/REQUIREMENTS.md §4.
    return JSON.stringify(
      Object.fromEntries(
        services.map((s) => [s.code, (s.priceCents / 100).toFixed(2)]),
      ),
    );
  }

  // Switches on RentalsService's typed error code instead of substring-
  // matching its exception message (see docs/CODE_REVIEW.md M-3) — renaming
  // a message there can no longer silently break this mapping.
  private mapRentalError(err: unknown): string {
    if (!isRentalErrorCode(err)) {
      // An unclassified error (provider outage, a real bug, a DB error) —
      // the client still just sees NO_NUMBERS (a script shouldn't have to
      // parse a stack trace), but this is the only place that failure is
      // otherwise invisible, so log it here rather than losing it.
      this.logger.warn(
        `Unmapped rental error, returning NO_NUMBERS: ${err instanceof Error ? err.message : String(err)}`,
      );
      return 'NO_NUMBERS';
    }
    switch (err.code) {
      case RentalErrorCode.MAX_PRICE_EXCEEDED:
        return 'MAX_PRICE_EXCEEDED';
      case RentalErrorCode.NOT_ENOUGH_BALANCE:
        return 'NO_BALANCE';
      case RentalErrorCode.TOO_MANY_ACTIVE_RENTALS:
        return 'TOO_MANY_ACTIVE_RENTALS';
      case RentalErrorCode.UNKNOWN_SERVICE:
        return 'BAD_SERVICE';
      default:
        return 'NO_NUMBERS';
    }
  }
}
