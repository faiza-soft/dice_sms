import { hashApiKey } from './auth.helpers';
import { ApiKeyService } from './api-key.service';

describe('ApiKeyService', () => {
  let prisma: any;
  let service: ApiKeyService;

  beforeEach(() => {
    prisma = {
      user: { update: jest.fn(), findUnique: jest.fn() },
    };
    service = new ApiKeyService(prisma);
  });

  it('regenerateApiKey stores only the hash and returns the raw key once', async () => {
    const result = await service.regenerateApiKey('user-1');
    expect(result.apiKey).toMatch(/^odosms_[0-9a-f]{48}$/);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { apiKeyHash: hashApiKey(result.apiKey) },
    });
  });

  it('findByApiKey looks up by the hash, never the raw key', async () => {
    await service.findByApiKey('odosms_rawkeyvalue');
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { apiKeyHash: hashApiKey('odosms_rawkeyvalue') },
    });
  });
});
