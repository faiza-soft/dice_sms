import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/** Largest page size any real UI ever requests (rentalTabs.ts's PAGE_SIZES tops out at 50) — headroom above that, not an invitation to raise it. */
const MAX_LIMIT = 100;

/** Shared shape for every paginated+searchable list endpoint (admin and client-facing alike). */
export class ListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  limit?: number;

  @IsOptional()
  @IsString()
  search?: string;

  /** Comma-separated filter value(s), interpreted by whichever service actually uses it (e.g. rentals' status tabs). */
  @IsOptional()
  @IsString()
  status?: string;

  /** Calling-code prefix (e.g. "1", "44") — rentals' Country filter. See rentals/calling-codes.ts. */
  @IsOptional()
  @IsString()
  country?: string;

  /** "long" | "short" — rentals' Long-term/Short-term tab, maps onto the Rental.isLtr flag. */
  @IsOptional()
  @IsString()
  type?: string;

  /** ProviderAccount.id — admin Services page's provider filter, matches any service with at least one mapping to this provider. */
  @IsOptional()
  @IsString()
  providerAccountId?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export function paginate<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    limit,
    pageCount: Math.max(1, Math.ceil(total / limit)),
  };
}
