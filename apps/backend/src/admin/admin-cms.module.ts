import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { UploadsModule } from '../uploads/uploads.module';
import { AdminAuditModule } from './admin-audit.module';
import { AdminBlogController } from './admin-blog.controller';
import { AdminBlogService } from './admin-blog.service';
import { AdminCmsController } from './admin-cms.controller';
import { AdminCmsService } from './admin-cms.service';
import { AdminContactController } from './admin-contact.controller';
import { AdminContactService } from './admin-contact.service';
import { AdminFaqController } from './admin-faq.controller';
import { AdminFaqService } from './admin-faq.service';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminTestimonialsController } from './admin-testimonials.controller';
import { AdminTestimonialsService } from './admin-testimonials.service';

/** Public-site content management (docs/CODE_REVIEW.md A-4): banner, FAQ, blog, testimonials, and site-wide settings. */
@Module({
  imports: [AdminAuditModule, MailModule, UploadsModule],
  controllers: [
    AdminCmsController,
    AdminContactController,
    AdminFaqController,
    AdminBlogController,
    AdminSettingsController,
    AdminTestimonialsController,
  ],
  providers: [
    AdminCmsService,
    AdminContactService,
    AdminFaqService,
    AdminBlogService,
    AdminSettingsService,
    AdminTestimonialsService,
  ],
})
export class AdminCmsModule {}
