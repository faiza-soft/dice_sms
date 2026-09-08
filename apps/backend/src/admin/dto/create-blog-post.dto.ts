import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateBlogPostDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(500)
  excerpt!: string;

  @IsString()
  @MaxLength(50000)
  content!: string;

  /** slug is generated server-side from title (see admin-blog.service.ts) — never accepted from the client. */
  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  coverImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authorName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authorRole?: string;
}
