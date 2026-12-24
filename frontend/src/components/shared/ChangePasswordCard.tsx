import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Save } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { useRole } from '@/context/RoleContext';
import { Button, Card, Input, Label } from '@/components/ui/Primitives';

export function ChangePasswordCard() {
  const { notify } = useToast();
  const { refreshUser } = useRole();

  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (form.newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/auth/change-password', form);
      notify(res.data.message || 'Password updated successfully.', 'success');
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await refreshUser();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Could not change password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="max-w-3xl p-6">
      <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-4">
        <div className="rounded-xl bg-navy-50 p-2 text-navy-900">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">Change Password</h3>
          <p className="text-xs text-slate-500">
            Update your login password. Previous sessions issued before this change will be invalidated.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="cp-current">Current Password *</Label>
          <div className="relative">
            <Input
              id="cp-current"
              type={show.current ? 'text' : 'password'}
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              className="pr-9"
              required
            />
            <button
              type="button"
              onClick={() => setShow((s) => ({ ...s, current: !s.current }))}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              aria-label="Toggle current password"
            >
              {show.current ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div>
          <Label htmlFor="cp-new">New Password (min 8 chars) *</Label>
          <div className="relative">
            <Input
              id="cp-new"
              type={show.next ? 'text' : 'password'}
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              className="pr-9"
              required
            />
            <button
              type="button"
              onClick={() => setShow((s) => ({ ...s, next: !s.next }))}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              aria-label="Toggle new password"
            >
              {show.next ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div>
          <Label htmlFor="cp-confirm">Confirm New Password *</Label>
          <div className="relative">
            <Input
              id="cp-confirm"
              type={show.confirm ? 'text' : 'password'}
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className="pr-9"
              required
            />
            <button
              type="button"
              onClick={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              aria-label="Toggle confirm password"
            >
              {show.confirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="sm:col-span-3 flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
