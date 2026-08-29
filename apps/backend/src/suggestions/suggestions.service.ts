import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SuggestServiceDto } from './dto/suggest-service.dto';

@Injectable()
export class SuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: SuggestServiceDto) {
    return this.prisma.serviceSuggestion.create({
      data: { name: dto.name, note: dto.note, submittedEmail: dto.email },
      select: { id: true, createdAt: true },
    });
  }
}
