export type UserRole = 'user' | 'staff' | 'admin';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  /// Must match the User row's current tokenVersion or the token is treated
  /// as revoked — see JwtStrategy.validate(). Bumped by logout() and
  /// deleteAccount() so a stolen/old token stops working immediately instead
  /// of staying valid until its natural 7-day expiry.
  tokenVersion: number;
  /// Lets proxy.ts keep unverified accounts out of the client area without a
  /// backend round-trip on every navigation. Optional because tokens issued
  /// before this claim existed are still valid for up to 7 days — proxy.ts
  /// treats a missing value as "unknown" and lets the request through rather
  /// than bouncing everyone who is already signed in.
  emailVerified?: boolean;
}
