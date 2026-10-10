import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateBlogPostDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(50000)
  content!: string;

  /** slug is generated server-side from title (see admin-blog.service.ts) — never accepted from the client. */
  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  coverImageUrl?: string;

  @IsString()
  @MaxLength(100)
  category!: string;

  /**
   * excerpt/authorName/authorRole are never accepted from the client —
   * excerpt is derived from `content` and author fields from the acting
   * admin's own account, both in admin-blog.service.ts. Keeping them out of
   * this DTO entirely (rather than accepting-then-ignoring) means a client
   * sending them gets rejected by the global ValidationPipe's
   * forbidNonWhitelisted instead of silently seeming to work.
   */
}
