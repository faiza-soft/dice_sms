import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ApiKeyGuard } from './api-key.guard';

/**
 * Covers TESTING_STRATEGY.md §3 priority #5 / §4's "invalid API key and
 * banned user via legacy API" — ApiKeyGuard is the sole gate in front of
 * the entire legacy sms-activate-compatible surface, so a bug here means
 * either a locked-out legitimate integration or unauthorized access to it.
 */
describe('ApiKeyGuard', () => {
  let authService: any;
  let guard: ApiKeyGuard;

  beforeEach(() => {
    authService = { findByApiKey: jest.fn() };
    guard = new ApiKeyGuard(authService);
  });

  function contextWithQuery(query: Record<string, unknown>): ExecutionContext {
    const request: any = { query };
    return {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
  }

  it('rejects with BAD_KEY when no api_key query param is present', async () => {
    const ctx = contextWithQuery({});
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(ctx)).rejects.toThrow('BAD_KEY');
    expect(authService.findByApiKey).not.toHaveBeenCalled();
  });

  it('rejects with BAD_KEY when the key matches no account', async () => {
    authService.findByApiKey.mockResolvedValue(null);
    await expect(
      guard.canActivate(contextWithQuery({ api_key: 'wrong' })),
    ).rejects.toThrow('BAD_KEY');
  });

  it('rejects with BAD_KEY (not an unhandled 500) when api_key is empty', async () => {
    await expect(
      guard.canActivate(contextWithQuery({ api_key: '' })),
    ).rejects.toThrow('BAD_KEY');
    expect(authService.findByApiKey).not.toHaveBeenCalled();
  });

  /**
   * ADR-007 regression coverage — the actual bug: Express parses a repeated
   * query param (?api_key=a&api_key=b) as a string[], which previously
   * reached hashApiKey()'s crypto.createHash().update() unchanged — that
   * throws a TypeError on a non-string, producing an unhandled 500 instead
   * of a clean 401. Same for a nested-object form (?api_key[x]=y), which
   * Express parses as a plain object.
   */
  it('rejects with BAD_KEY (not a crash) when api_key is a duplicated/array query param', async () => {
    await expect(
      guard.canActivate(contextWithQuery({ api_key: ['a', 'b'] })),
    ).rejects.toThrow('BAD_KEY');
    expect(authService.findByApiKey).not.toHaveBeenCalled();
  });

  it('rejects with BAD_KEY (not a crash) when api_key is a malformed nested-object query param', async () => {
    await expect(
      guard.canActivate(contextWithQuery({ api_key: { x: 'y' } })),
    ).rejects.toThrow('BAD_KEY');
    expect(authService.findByApiKey).not.toHaveBeenCalled();
  });

  it('rejects with BANNED for a valid key belonging to a banned account', async () => {
    authService.findByApiKey.mockResolvedValue({
      id: 'user-1',
      isBanned: true,
    });
    await expect(
      guard.canActivate(contextWithQuery({ api_key: 'valid' })),
    ).rejects.toThrow('BANNED');
  });

  it('allows the request through and attaches the resolved user for a valid key', async () => {
    const user = { id: 'user-1', isBanned: false };
    authService.findByApiKey.mockResolvedValue(user);
    const request: any = { query: { api_key: 'valid' } };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.odoUser).toBe(user);
  });
});
