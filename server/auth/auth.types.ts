import type { UserRole } from '../db/schema.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
}

export const AUTH_COOKIE = 'vt_token';
