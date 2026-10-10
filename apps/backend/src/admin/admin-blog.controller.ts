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
import { AdminOnly } from '../auth/decorators/admin-only.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/jwt-payload';
import { AdminBlogService } from './admin-blog.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { ListQueryDto } from '../common/dto/list-query.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';

@ApiTags('admin-blog')
@AdminOnly()
@Controller('admin/blog')
export class AdminBlogController {
  constructor(private readonly adminBlogService: AdminBlogService) {}

  @Get()
  findAll(@Query() query: ListQueryDto) {
    return this.adminBlogService.findAll(query);
  }

  /** Backs both the cover-image picker and the content editor's inline image button — one upload, same Cloudinary folder either way. */
  @Post('upload-image')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.adminBlogService.uploadImage(file);
  }

  @Post()
  create(@CurrentUser() admin: JwtPayload, @Body() dto: CreateBlogPostDto) {
    return this.adminBlogService.create(admin.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateBlogPostDto,
  ) {
    return this.adminBlogService.update(admin.sub, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    return this.adminBlogService.remove(admin.sub, id);
  }
}
