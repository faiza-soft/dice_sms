import { Module } from '@nestjs/common';
import { AdminAuditModule } from './admin-audit.module';
import { AdminBlogController } from './admin-blog.controller';
import { AdminBlogService } from './admin-blog.service';
import { AdminCmsController } from './admin-cms.controller';
import { AdminCmsService } from './admin-cms.service';
import { AdminFaqController } from './admin-faq.controller';
import { AdminFaqService } from './admin-faq.service';
import { AdminFeaturesController } from './admin-features.controller';
import { AdminFeaturesService } from './admin-features.service';
import { AdminPagesController } from './admin-pages.controller';
import { AdminPagesService } from './admin-pages.service';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminTestimonialsController } from './admin-testimonials.controller';
import { AdminTestimonialsService } from './admin-testimonials.service';

/** Public-site content management (docs/CODE_REVIEW.md A-4): banner, FAQ, features, pages, blog, testimonials, and site-wide settings. */
@Module({
  imports: [AdminAuditModule],
  controllers: [
    AdminCmsController,
    AdminFaqController,
    AdminFeaturesController,
    AdminPagesController,
    AdminBlogController,
    AdminSettingsController,
    AdminTestimonialsController,
  ],
  providers: [
    AdminCmsService,
    AdminFaqService,
    AdminFeaturesService,
    AdminPagesService,
    AdminBlogService,
    AdminSettingsService,
    AdminTestimonialsService,
  ],
})
export class AdminCmsModule {}
