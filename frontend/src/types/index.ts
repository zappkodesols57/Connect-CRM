export type MediaFormat = 'IMAGE' | 'REEL' | 'CAROUSEL' | 'STORY';
export type ItemStatus =
  | 'DRAFT'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'INTERNAL_APPROVED'
  | 'READY_FOR_CLIENT'
  | 'CHANGES_REQ'
  | 'APPROVED'
  | 'PUBLISHED';
export type CalendarStatus = 'PLANNING' | 'SHARED' | 'APPROVED' | 'LOCKED';
export type PostCategory = 'REGULAR' | 'EXTRA';
export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'NORMAL';

export interface CalendarItemNote {
  id: number;
  author: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
  text: string;
  created_at: string;
}

export interface CalendarItem {
  id: number;
  calendar: number;
  sr_no: number;
  scheduled_date: string;
  scheduled_time?: string | null;
  day_of_week: string;
  special_day?: string | null;
  content_pillar: string;
  format: MediaFormat;
  visual_brief?: string | null;
  reel_bytes_script?: string | null;
  caption?: string | null;
  hashtags?: string | null;
  status: ItemStatus;
  post_category?: PostCategory;
  priority?: PriorityLevel;
  media_type: 'image' | 'reel' | 'carousel';
  media_url?: string | null;
  uploaded_asset_url?: string | null;
  reference_url?: string | null;
  internal_notes?: string | null;
  team_notes?: CalendarItemNote[];
  suggestion?: string | null;
  assigned_to?: Employee | null;
  brand?: string | null;
}

export interface Employee {
  id: number;
  user_id: string;
  first_name: string;
  last_name: string;
  email_id: string;
  team_group: string;
  mobile_number: string;
  designation: string;
  avatar_color?: string;
  is_manager?: boolean;
  can_assign_tasks?: boolean;
  is_active?: boolean;
}

export interface MonthlyCalendar {
  id: number;
  client: number;
  month: string;
  year: number;
  title: string;
  status: CalendarStatus;
  target_creatives: number;
  target_reels: number;
  target_stories: number;
  items?: CalendarItem[];
  total_items?: number;
  approved_items?: number;
}

export interface Client {
  id: number;
  name: string;
  slug: string;
  code: string;
  logo_url?: string | null;
  primary_color: string;
  secondary_color?: string;
  color_palette?: string;
  industry?: string;
  website_url?: string;
  moto?: string;
  cta?: string;
  brand_values?: string;
  guidelines?: string;
  created_at?: string;
  target_creatives: number;
  target_reels: number;
  target_stories: number;
  special_notes?: string | null;
  brands?: string[];
  calendars?: MonthlyCalendar[];
  active_calendar?: {
    id: number;
    month: string;
    year: number;
    status: CalendarStatus;
    total_items: number;
    approved_items: number;
    target_creatives: number;
    target_reels: number;
  } | null;
}

export interface AdHocTask {
  id: number;
  title: string;
  description?: string;
  client_id?: number;
  client_name?: string;
  assigned_to: Employee;
  assigned_by: string;
  due_date: string;
  priority: PriorityLevel;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  reference_url?: string | null;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  sender_id?: number;
  sender_name: string;
  sender_role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
  avatar_color?: string;
  client_id?: number;
  client_name?: string;
  task_id?: number;
  item_id?: number;
  message: string;
  created_at: string;
}

export type UserRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';

// The logged-in user as returned by GET /api/auth/me/
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  name: string;
  role: UserRole;
  mobile_number: string;
  designation: string;
  team_group: string;
  avatar_color: string;
  can_assign_tasks: boolean;
  client: { id: number; slug: string; name: string } | null;
}

export type SocialPlatform = 'FACEBOOK' | 'INSTAGRAM' | 'LINKEDIN' | 'PINTEREST' | 'YOUTUBE';

// A team member from the Django DB (assignable to social accounts)
export interface TeamMember {
  id: number;
  name: string;
  designation: string;
  team_group: string;
}

export interface SocialAccount {
  id: number;
  client: number;
  client_name: string;
  platform: SocialPlatform;
  handle: string;
  profile_url: string;
  assigned_to: number | null;
  assigned_to_name: string | null;
  is_active: boolean;
}

// Client targets vs actual numbers for one account in one month
export interface SocialMonthlyMetric {
  id: number;
  account: number;
  client: number;
  platform: SocialPlatform;
  handle: string;
  assigned_to_name: string | null;
  month: number;
  year: number;
  target_followers: number;
  target_reach: number;
  starting_followers: number;
  followers: number;
  following: number | null;
  actual_reach: number;
  views: number | null;
  notes: string;
  net_gain: number;
  follower_target_pct: number | null;
  reach_target_pct: number | null;
  updated_at: string;
  updated_at_display: string | null;
}

export interface ShootSchedule {
  id: number;
  client_id: number;
  client_name: string;
  shoot_date: string;
  shoot_time: string;
  location: string;
  brief: string;
  assigned_crew: Employee[];
  status: 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
  reminder_note?: string;
  created_at: string;
}

// Agency team member as the admin manages it (/api/auth/team-members/)
export interface TeamMemberRecord {
  id: number;
  username: string;
  name: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile_number: string;
  designation: string;
  team_group: string;
  role: 'MANAGER' | 'EMPLOYEE';
  can_assign_tasks: boolean;
  is_active: boolean;
  avatar_color: string;
  date_joined: string;
}

export interface TeamMemberCreatePayload {
  first_name: string;
  last_name: string;
  email: string;
  mobile_number: string;
  designation: string;
  team_group: string;
  role: 'MANAGER' | 'EMPLOYEE';
  can_assign_tasks: boolean;
  password: string;
}
