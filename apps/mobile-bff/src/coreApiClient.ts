import axios from 'axios';
import { config } from './config';

/**
 * All business logic (auth, rentals, wallet, referrals) lives in the NestJS
 * core API. This BFF never touches the database directly — it only
 * reshapes requests/responses for the mobile client and forwards the
 * caller's Authorization header through.
 */
export const coreApi = axios.create({
  baseURL: config.coreApiUrl,
  timeout: 10_000,
});

export function withAuth(token?: string) {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
}
