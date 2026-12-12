import { AuthUser } from '../types';
import { apiFetch, apiJson, ensureCsrfCookie } from './http';

export type LoginPortal = 'admin' | 'team' | 'client';

export const authApi = {
  async login(portal: LoginPortal, identifier: string, password: string): Promise<AuthUser> {
    await ensureCsrfCookie();
    return apiJson<AuthUser>(
      '/api/auth/login/',
      { method: 'POST', body: JSON.stringify({ portal, identifier: (identifier ?? '').trim(), password }) },
      'Login failed'
    );
  },

  async logout(): Promise<void> {
    await apiFetch('/api/auth/logout/', { method: 'POST' }, 'Logout failed');
  },

  /** Current session user, or null when not logged in. */
  async me(): Promise<AuthUser | null> {
    const res = await fetch('/api/auth/me/', { credentials: 'same-origin' });
    if (!res.ok) return null;
    return res.json();
  },

  createClientLogin(client: number, username: string, password: string): Promise<AuthUser> {
    return apiJson<AuthUser>(
      '/api/auth/client-users/',
      { method: 'POST', body: JSON.stringify({ client, username: (username ?? '').trim(), password }) },
      'Could not create client login'
    );
  },
};
