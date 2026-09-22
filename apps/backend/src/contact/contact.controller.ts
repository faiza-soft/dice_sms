import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { ContactService } from './contact.service';
import { CreateContactMessageDto } from './dto/create-contact-message.dto';

/** Public — the Contact page's form submits here with no login. */
@ApiTags('contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  // Same rationale as auth's signup/login throttling — a public,
  // unauthenticated write endpoint is otherwise cheap to spam.
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async create(@Body() dto: CreateContactMessageDto) {
    await this.contactService.create(dto);
    return { ok: true };
  }
}
