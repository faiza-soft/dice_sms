import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateBlogPostDto {
  @IsString()
  @MaxLength(150)
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, { message: 'slug must be lowercase, hyphen-separated (e.g. my-post-title)' })
  slug!: string;

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(500)
  excerpt!: string;

  @IsString()
  @MaxLength(50000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
