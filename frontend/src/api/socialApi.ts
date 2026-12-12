import { SocialAccount, SocialMonthlyMetric, TeamMember } from '../types';
import { apiJson } from './http';

const SOCIAL_BASE = '/api/social';

interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

const query = (params: Record<string, string | number | undefined>) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  });
  return qs.toString();
};

const getPage = <T,>(path: string, params: Record<string, string | number | undefined>) =>
  apiJson<Paginated<T>>(`${SOCIAL_BASE}/${path}/?${query(params)}`, {}, `Failed to load ${path}`);

const send = <T,>(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<T> =>
  apiJson<T>(`${SOCIAL_BASE}/${path}`, { method, body: JSON.stringify(body) }, 'Save failed');

export type SocialAccountInput = Pick<SocialAccount, 'client' | 'platform' | 'handle' | 'profile_url' | 'assigned_to'>;

export type SocialMetricInput = Pick<
  SocialMonthlyMetric,
  'target_followers' | 'target_reach' | 'followers' | 'following' | 'actual_reach' | 'views'
> & { starting_followers?: number };

export const socialApi = {
  getAccounts: (client: number, page = 1) =>
    getPage<SocialAccount>('accounts', { client, page, page_size: 100 }),

  getMetrics: (client: number, month: number, year: number, page = 1) =>
    getPage<SocialMonthlyMetric>('metrics', { client, month, year, page, page_size: 100 }),

  getTeamMembers: () => getPage<TeamMember>('team-members', { page_size: 100 }),

  createAccount: (data: SocialAccountInput) => send<SocialAccount>('POST', 'accounts/', data),

  updateAccount: (id: number, data: Partial<SocialAccountInput>) =>
    send<SocialAccount>('PATCH', `accounts/${id}/`, data),

  createMetric: (data: SocialMetricInput & { account: number; month: number; year: number }) =>
    send<SocialMonthlyMetric>('POST', 'metrics/', data),

  updateMetric: (id: number, data: Partial<SocialMetricInput>) =>
    send<SocialMonthlyMetric>('PATCH', `metrics/${id}/`, data),
};
