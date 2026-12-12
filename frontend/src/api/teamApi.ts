import { Employee, TeamMemberCreatePayload, TeamMemberRecord } from '../types';
import { apiJson } from './http';

const BASE = '/api/auth/team-members/';

interface Page<T> {
  count: number;
  next: string | null;
  results: T[];
}

// Tailwind avatar colours; DB default is a hex value, so pick a stable colour from the id
const AVATAR_CLASSES = [
  'bg-indigo-600', 'bg-purple-600', 'bg-pink-600', 'bg-blue-600',
  'bg-teal-600', 'bg-amber-600', 'bg-emerald-600', 'bg-cyan-600',
];

/** Team member from the server, in the Employee shape the UI uses. */
export const toEmployee = (m: TeamMemberRecord): Employee => ({
  id: m.id,
  user_id: m.mobile_number,
  first_name: m.first_name,
  last_name: m.last_name,
  email_id: m.email,
  team_group: m.team_group,
  mobile_number: m.mobile_number,
  designation: m.designation,
  avatar_color: m.avatar_color?.startsWith('bg-') ? m.avatar_color : AVATAR_CLASSES[m.id % AVATAR_CLASSES.length],
  is_manager: m.role === 'MANAGER',
  can_assign_tasks: m.can_assign_tasks,
  is_active: m.is_active,
});

export const teamApi = {
  /** All team members (admin also gets inactive ones), loaded page by page. */
  async list(): Promise<TeamMemberRecord[]> {
    const all: TeamMemberRecord[] = [];
    for (let page = 1; page <= 20; page++) {
      const data = await apiJson<Page<TeamMemberRecord>>(`${BASE}?page_size=100&page=${page}`, {}, 'Could not load team');
      all.push(...data.results);
      if (!data.next) break;
    }
    return all;
  },

  create(payload: TeamMemberCreatePayload): Promise<TeamMemberRecord> {
    const clean = { ...payload };
    for (const key of ['first_name', 'last_name', 'email', 'mobile_number', 'designation', 'team_group'] as const) {
      clean[key] = (clean[key] ?? '').trim();
    }
    return apiJson<TeamMemberRecord>(BASE, { method: 'POST', body: JSON.stringify(clean) }, 'Could not add team member');
  },

  update(id: number, changes: Partial<Omit<TeamMemberRecord, 'id' | 'username' | 'name' | 'date_joined'>>) {
    return apiJson<TeamMemberRecord>(
      `${BASE}${id}/`,
      { method: 'PATCH', body: JSON.stringify(changes) },
      'Could not update team member'
    );
  },
};
