import type { Reminder } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const reminderApi = {
  async getReminders(): Promise<Reminder[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/reminders`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to fetch reminders');
      const json = await response.json();
      return json.success && Array.isArray(json.data) ? json.data : [];
    } catch (error) {
      console.warn('[API] Server offline or unreachable, using local storage cache:', error);
      return [];
    }
  },

  async createReminder(reminderData: Partial<Reminder>): Promise<Reminder | null> {
    try {
      const payload = { ...reminderData };
      if (payload.id && payload.id.startsWith('rem_')) {
        delete payload.id;
      }

      const response = await fetch(`${API_BASE_URL}/reminders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error('Failed to create reminder');
      const json = await response.json();
      return json.success ? json.data : null;
    } catch (error) {
      console.warn('[API] Error saving reminder to server:', error);
      return null;
    }
  },

  async updateReminder(id: string, reminderData: Partial<Reminder>): Promise<Reminder | null> {
    if (!id || id.startsWith('rem_')) {
      return null;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/reminders/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(reminderData),
      });
      if (!response.ok) throw new Error('Failed to update reminder');
      const json = await response.json();
      return json.success ? json.data : null;
    } catch (error) {
      console.warn('[API] Error updating reminder on server:', error);
      return null;
    }
  },

  async deleteReminder(id: string): Promise<boolean> {
    if (!id || id.startsWith('rem_')) {
      return true;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/reminders/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await response.json();
      return !!json.success;
    } catch (error) {
      console.warn('[API] Error deleting reminder on server:', error);
      return false;
    }
  },
};
