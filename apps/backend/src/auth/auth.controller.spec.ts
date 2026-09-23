import { AuthController } from './auth.controller';

/**
 * ADR-007 regression coverage — the actual bug: X-Client-IP was trusted at
 * face value by signup()/googleLogin(), used to skip
 * SessionService.resolveReferral()'s self-referral check. A caller hitting
 * this backend directly (it's reachable on its own port, not solely
 * through the frontend) could spoof that header to dodge the check and
 * collect referral commissions on a self-referred signup. Fixed by only
 * trusting it when accompanied by a matching X-Internal-Proxy-Secret,
 * which only the frontend's own proxy routes know.
 */
describe('AuthController', () => {
  let session: any;
  let config: any;
  let controller: AuthController;

  const REAL_SECRET = 'a'.repeat(32);

  beforeEach(() => {
    session = {
      signup: jest.fn().mockResolvedValue({ user: {}, accessToken: 'tok' }),
      loginWithGoogle: jest
        .fn()
        .mockResolvedValue({ user: {}, accessToken: 'tok' }),
    };
    config = { get: jest.fn().mockReturnValue(REAL_SECRET) };
    controller = new AuthController(
      session,
      {} as any, // twoFactor
      {} as any, // passwordReset
      {} as any, // emailVerification
      {} as any, // apiKey
      {} as any, // profile
      config,
    );
  });

  describe('signup', () => {
    it('passes the client IP through when the internal-proxy secret matches', async () => {
      await controller.signup({} as any, '1.2.3.4', REAL_SECRET);
      expect(session.signup).toHaveBeenCalledWith(expect.anything(), '1.2.3.4');
    });

    it('drops the client IP when the internal-proxy secret is missing (a caller hitting the API directly)', async () => {
      await controller.signup({} as any, '1.2.3.4', undefined);
      expect(session.signup).toHaveBeenCalledWith(expect.anything(), undefined);
    });

    it('drops the client IP when the internal-proxy secret does not match (a spoofed header, same length)', async () => {
      await controller.signup({} as any, '1.2.3.4', 'b'.repeat(32));
      expect(session.signup).toHaveBeenCalledWith(expect.anything(), undefined);
    });

    it('drops the client IP when the internal-proxy secret does not match (a spoofed header, different length)', async () => {
      await controller.signup({} as any, '1.2.3.4', 'short');
      expect(session.signup).toHaveBeenCalledWith(expect.anything(), undefined);
    });

    it('drops the client IP when no IP was sent at all, regardless of the secret', async () => {
      await controller.signup({} as any, undefined, REAL_SECRET);
      expect(session.signup).toHaveBeenCalledWith(expect.anything(), undefined);
    });
  });

  describe('googleLogin', () => {
    it('passes the client IP through when the internal-proxy secret matches', async () => {
      await controller.googleLogin({} as any, '1.2.3.4', REAL_SECRET);
      expect(session.loginWithGoogle).toHaveBeenCalledWith(
        expect.anything(),
        '1.2.3.4',
      );
    });

    it('drops the client IP when the internal-proxy secret does not match', async () => {
      await controller.googleLogin({} as any, '1.2.3.4', 'b'.repeat(32));
      expect(session.loginWithGoogle).toHaveBeenCalledWith(
        expect.anything(),
        undefined,
      );
    });
  });
});
