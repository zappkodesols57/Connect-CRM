import { SocialAccount, SocialMonthlyMetric, TeamMember } from '../types';

const SOCIAL_BASE = '/api/social';

interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// Turns a DRF validation response ({ field: ["msg"] }) into one readable line
const readError = async (res: Response, fallback: string): Promise<string> => {
  try {
    const body = await res.json();
    if (body && typeof body === 'object') {
      return Object.entries(body)
        .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(' ') : String(msgs)}`)
        .join(' | ');
    }
  } catch {
    // not JSON
  }
  return fallback;
};

const query = (params: Record<string, string | number | undefined>) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  });
  return qs.toString();
};

const getPage = async <T,>(path: string, params: Record<string, string | number | undefined>) => {
  const res = await fetch(`${SOCIAL_BASE}/${path}/?${query(params)}`);
  if (!res.ok) throw new Error(await readError(res, `Failed to load ${path}`));
  return (await res.json()) as Paginated<T>;
};

const send = async <T,>(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<T> => {
  const res = await fetch(`${SOCIAL_BASE}/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res, 'Save failed'));
  return res.json();
};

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
