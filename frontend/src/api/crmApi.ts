import { Client, MonthlyCalendar, CalendarItem } from '../types';

const API_BASE = '/api';
// Django serves clients under /api/crm/ (see backend/zkconnect/urls.py)
const CLIENTS_BASE = `${API_BASE}/crm/clients`;

export interface ClientCreatePayload {
  name: string;
  slug: string;
  code: string;
  industry?: string;
  website_url?: string;
  logo_url?: string;
  primary_color: string;
  secondary_color?: string;
  color_palette?: string;
  moto?: string;
  cta?: string;
  brand_values?: string;
  guidelines?: string;
  target_creatives: number;
  target_reels: number;
  target_stories: number;
  special_notes?: string;
}

// Turns a DRF validation response ({ field: ["msg"] }) into one readable line
const readApiError = async (res: Response, fallback: string): Promise<string> => {
  try {
    const body = await res.json();
    if (body && typeof body === 'object') {
      return Object.entries(body)
        .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(' ') : String(msgs)}`)
        .join(' | ');
    }
  } catch {
    // response was not JSON
  }
  return fallback;
};

export const crmApi = {
  // Clients
  async getClients(): Promise<Client[]> {
    const res = await fetch(`${CLIENTS_BASE}/`);
    if (!res.ok) throw new Error('Failed to fetch clients');
    return res.json();
  },

  async createClient(data: ClientCreatePayload): Promise<Client> {
    const res = await fetch(`${CLIENTS_BASE}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await readApiError(res, 'Failed to create client'));
    return res.json();
  },

  // Calendars
  async getCalendar(id: number): Promise<MonthlyCalendar> {
    const res = await fetch(`${API_BASE}/calendars/${id}/`);
    if (!res.ok) throw new Error('Failed to fetch calendar');
    return res.json();
  },

  async createCalendarForClient(data: {
    client_id: number;
    month: string;
    year: number;
    target_creatives: number;
    target_reels: number;
    target_stories: number;
    brief?: string;
  }): Promise<MonthlyCalendar> {
    const res = await fetch(`${API_BASE}/calendars/create-for-client/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to create calendar');
    return res.json();
  },

  // Items
  async addCalendarItem(data: Partial<CalendarItem>): Promise<CalendarItem> {
    const res = await fetch(`${API_BASE}/items/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Failed to add calendar item');
    return res.json();
  },

  async deleteCalendarItem(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/items/${id}/`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete item');
  },

  async suggestItem(id: number, feedback: string): Promise<CalendarItem> {
    const res = await fetch(`${API_BASE}/items/${id}/suggest/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feedback }),
    });
    if (!res.ok) throw new Error('Failed to submit suggestion');
    return res.json();
  },

  async approveItem(id: number): Promise<CalendarItem> {
    const res = await fetch(`${API_BASE}/items/${id}/approve/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to approve item');
    return res.json();
  },

  async approveAllItems(calendarId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/items/approve-all/${calendarId}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error('Failed to approve all items');
  },

  // Export to Excel Download URL
  getExportExcelUrl(calendarId: number): string {
    return `${API_BASE}/calendars/${calendarId}/export-excel/`;
  }
};
