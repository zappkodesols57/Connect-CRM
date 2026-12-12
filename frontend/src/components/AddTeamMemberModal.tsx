import React, { useState } from 'react';
import { Loader2, UserPlus, X } from 'lucide-react';
import { TeamMemberCreatePayload } from '../types';
import { PasswordInput } from './PasswordInput';

interface AddTeamMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Saves on the server; throws with a readable message on validation errors. */
  onSubmit: (payload: TeamMemberCreatePayload) => Promise<void>;
}

const EMPTY: TeamMemberCreatePayload = {
  first_name: '',
  last_name: '',
  email: '',
  mobile_number: '',
  designation: '',
  team_group: 'Social Media Team',
  role: 'EMPLOYEE',
  can_assign_tasks: false,
  password: '',
};

/** Admin adds an agency team member. The member logs in on the Team portal with mobile number + password. */
export const AddTeamMemberModal: React.FC<AddTeamMemberModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [form, setForm] = useState<TeamMemberCreatePayload>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const set = <K extends keyof TeamMemberCreatePayload>(key: K, value: TeamMemberCreatePayload[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const close = () => {
    setForm(EMPTY);
    setError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const mobile = (form.mobile_number ?? '').replace(/\D/g, '');
    if (!(form.first_name ?? '').trim()) return setError('First name is required.');
    if (mobile.length !== 10) return setError('Enter a 10 digit mobile number.');
    if (!form.password) return setError('Password is required.');

    setSaving(true);
    try {
      await onSubmit({ ...form, mobile_number: mobile });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add team member');
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';
  const label = 'font-semibold text-slate-600 block mb-1 text-xs';

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <UserPlus className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-black text-slate-900">Add Team Member</h3>
          </div>
          <button type="button" onClick={close} className="p-1.5 rounded-lg hover:bg-slate-100" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-3 overflow-y-auto">
          {error && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">{error}</div>}

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={label}>First Name *</span>
              <input required value={form.first_name} onChange={(e) => set('first_name', e.target.value)} className={input} />
            </label>
            <label>
              <span className={label}>Last Name</span>
              <input value={form.last_name} onChange={(e) => set('last_name', e.target.value)} className={input} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={label}>Mobile Number * (login ID)</span>
              <input
                required
                inputMode="numeric"
                maxLength={10}
                value={form.mobile_number}
                onChange={(e) => set('mobile_number', e.target.value.replace(/\D/g, ''))}
                placeholder="10 digits"
                className={input}
              />
            </label>
            <label>
              <span className={label}>Email</span>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="Optional" className={input} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={label}>Designation</span>
              <input value={form.designation} onChange={(e) => set('designation', e.target.value)} placeholder="e.g. Graphic Designer" className={input} />
            </label>
            <label>
              <span className={label}>Team</span>
              <input value={form.team_group} onChange={(e) => set('team_group', e.target.value)} className={input} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <label>
              <span className={label}>Role</span>
              <select value={form.role} onChange={(e) => set('role', e.target.value as TeamMemberCreatePayload['role'])} className={input}>
                <option value="EMPLOYEE">Employee</option>
                <option value="MANAGER">Manager</option>
              </select>
            </label>
            <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 pb-2.5">
              <input type="checkbox" checked={form.can_assign_tasks} onChange={(e) => set('can_assign_tasks', e.target.checked)} />
              <span>Can assign tasks</span>
            </label>
          </div>

          <div>
            <span className={label}>Password * (for Team portal login)</span>
            <PasswordInput value={form.password} onChange={(v) => set('password', v)} placeholder="Min 8 characters" autoComplete="new-password" />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex justify-end space-x-2">
          <button type="button" onClick={close} className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center space-x-1.5 disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Add Member'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
