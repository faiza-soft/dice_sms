import { BlogService } from '../blog/blog.service';
import { TestimonialsService } from '../testimonials/testimonials.service';
import { FaqService } from '../faq/faq.service';
import { FeaturesService } from '../features/features.service';
import { ServicesService } from '../services/services.service';
import { ProviderRouterService } from '../provider/provider-router.service';

/**
 * ADR-007 — defense-in-depth coverage for the unbounded-findMany audit
 * finding: these public/hot-path list queries had no `take` ceiling at all.
 * None of these services had any prior test coverage, so this is minimal,
 * representative coverage of just the new bound — not a full behavioral
 * suite for each service.
 */
describe('take limits on previously-unbounded findMany calls', () => {
  it('BlogService.findAllPublished() caps its query', async () => {
    const prisma = {
      blogPost: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    await new BlogService(prisma).findAllPublished();
    expect(prisma.blogPost.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: expect.any(Number) }),
    );
  });

  it('TestimonialsService.findAllActive() caps its query', async () => {
    const prisma = {
      testimonial: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    await new TestimonialsService(prisma).findAllActive();
    expect(prisma.testimonial.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: expect.any(Number) }),
    );
  });

  it('FaqService.findAllActive() caps its query', async () => {
    const prisma = {
      faqItem: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    await new FaqService(prisma).findAllActive();
    expect(prisma.faqItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: expect.any(Number) }),
    );
  });

  it('FeaturesService.findAllActive() caps its query', async () => {
    const prisma = {
      feature: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    await new FeaturesService(prisma).findAllActive();
    expect(prisma.feature.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: expect.any(Number) }),
    );
  });

  it('ServicesService.findAllActive() caps its query', async () => {
    const prisma = {
      service: { findMany: jest.fn().mockResolvedValue([]) },
    } as any;
    await new ServicesService(prisma, {} as any).findAllActive();
    expect(prisma.service.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: expect.any(Number) }),
    );
  });

  it('ProviderRouterService.getAvailable() caps its query', async () => {
    const prisma = {
      providerAccount: {
        // One matching-adapter account so getAvailable() returns from its
        // primary path rather than falling through to the PROVIDER_MODE
        // fallback branch (a separate query this test isn't about).
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'acc-1', providerName: 'mock' }]),
      },
    } as any;
    const config = { get: jest.fn().mockReturnValue('mock') };
    const adapter = (name: string) => ({ name }) as any;
    const router = new ProviderRouterService(
      config as any,
      prisma,
      adapter('mock'),
      adapter('sms-man'),
      adapter('tellabot'),
      adapter('getatext'),
      adapter('durian-rcs'),
    );
    await router.getAvailable();
    expect(prisma.providerAccount.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: expect.any(Number) }),
    );
  });
});
