import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class UpdateBlogPostDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  content?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  coverImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  /** The admin table's on/off toggle PATCHes just this field. */
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  // excerpt/authorName/authorRole are never accepted from the client — see
  // create-blog-post.dto.ts's docstring. An edit that changes `content`
  // re-derives `excerpt` from it; author fields are set once at creation
  // and never reassigned by an edit.
}
