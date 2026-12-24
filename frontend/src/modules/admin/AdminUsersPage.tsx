import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, KeyRound, ShieldOff, ShieldCheck, Search, Edit3, RefreshCw, History } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { ChangePasswordCard } from '@/components/shared/ChangePasswordCard';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDateTime, humanizeEnum } from '@/utils/format';
import { UserRole } from '@/types';

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$';
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<any>(null);
  const [editForm, setEditForm] = useState({ fullName: '', email: '', role: 'STUDENT' as UserRole });
  const [resetTarget, setResetTarget] = useState<any>(null);
  const [newPassword, setNewPassword] = useState('');
  const [requireChange, setRequireChange] = useState(true);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'STUDENT' as UserRole,
    initialPassword: '',
    identifier: '',
    gateLocation: 'Main Campus Gate',
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data.data,
  });

  const auditsQuery = useQuery({
    queryKey: ['admin-account-audits'],
    queryFn: async () => (await api.get('/admin/account-audits')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/admin/users', form)).data,
    onSuccess: (res) => {
      notify(res.message || 'Account created!', 'success');
      setCreateOpen(false);
      setForm({
        fullName: '',
        email: '',
        phone: '',
        role: 'STUDENT',
        initialPassword: '',
        identifier: '',
        gateLocation: 'Main Campus Gate',
      });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-account-audits'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const editMutation = useMutation({
    mutationFn: async () => (await api.patch(`/admin/users/${editTarget.id}`, editForm)).data,
    onSuccess: (res) => {
      notify(res.message || 'Account updated!', 'success');
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-account-audits'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const resetMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/admin/users/${resetTarget.id}/reset-password`, {
          newPassword,
          mustChangePassword: requireChange,
        })
      ).data,
    onSuccess: (res) => {
      notify(res.message || 'Password reset!', 'success');
      setResetTarget(null);
      setNewPassword('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-account-audits'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      (await api.patch(`/admin/users/${id}/status`, { isActive })).data,
    onSuccess: (res) => {
      notify(res.message || 'Status updated!', 'info');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-account-audits'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (usersQuery.isLoading) return <LoadingState message="Loading user accounts..." />;
  if (usersQuery.error) return <ErrorState message={extractErrorMessage(usersQuery.error)} />;

  const users = (usersQuery.data || []).filter((u: any) => {
    const q = search.trim().toLowerCase();
    const matchSearch = !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchRole = !roleFilter || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management & Login Credentials"
        description="Manage accounts, edit registered emails, reset or generate temporary passwords, and review account activity. Existing plaintext passwords can never be viewed."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create Account
          </Button>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or email..."
              className="pl-9"
            />
          </div>
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-48">
            <option value="">All Roles</option>
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Teacher</option>
            <option value="ADMIN">Admin</option>
            <option value="WARDEN">Warden</option>
            <option value="SECURITY_GUARD">Security Guard</option>
          </Select>
        </div>
      </Card>

      <Card className="p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Name & Email</th>
                <th className="py-2 pr-3 font-semibold">Role</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 pr-3 font-semibold">Last Login</th>
                <th className="py-2 pr-3 font-semibold">Password Changed</th>
                <th className="py-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u: any) => (
                <tr key={u.id}>
                  <td className="py-3 pr-3">
                    <p className="font-bold text-slate-900">{u.fullName}</p>
                    <p className="text-[11px] text-slate-500">{u.email}</p>
                  </td>
                  <td className="py-3 pr-3"><StatusBadge status={u.role} /></td>
                  <td className="py-3 pr-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        u.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">
                    {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}
                  </td>
                  <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">
                    {u.mustChangePassword
                      ? 'Temp Password (Reset Req.)'
                      : u.passwordChangedAt
                      ? formatDateTime(u.passwordChangedAt)
                      : 'Initial Setup'}
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditTarget(u);
                          setEditForm({ fullName: u.fullName, email: u.email, role: u.role });
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResetTarget(u);
                          setNewPassword('');
                          setRequireChange(true);
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Reset
                      </Button>
                      <Button
                        size="sm"
                        variant={u.isActive ? 'ghost' : 'success'}
                        onClick={() => toggleStatusMutation.mutate({ id: u.id, isActive: !u.isActive })}
                      >
                        {u.isActive ? (
                          <ShieldOff className="h-3.5 w-3.5 text-rose-600" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Admin Change Own Password */}
      <ChangePasswordCard />

      {/* Account Activity Audit Log */}
      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
          <History className="h-4 w-4 text-navy-700" /> Account Activity & Security Audit
        </h3>
        {(auditsQuery.data || []).length === 0 ? (
          <p className="py-4 text-xs text-slate-500">No recent account or password audit events yet.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(auditsQuery.data || []).map((a: any) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-navy-900">{humanizeEnum(a.action)}</span> —{' '}
                  <span className="text-slate-700">{a.details}</span>{' '}
                  <span className="text-slate-400">(target: {a.targetEmail}, by: {a.actorName})</span>
                </div>
                <span className="text-[11px] text-slate-400">{formatDateTime(a.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Create Account Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create User Account">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div>
              <Label>Role *</Label>
              <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>
                <option value="STUDENT">Student</option>
                <option value="TEACHER">Teacher</option>
                <option value="ADMIN">Admin</option>
                <option value="WARDEN">Warden</option>
                <option value="SECURITY_GUARD">Security Guard</option>
              </Select>
            </div>
            <div><Label>Email *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="sm:col-span-2">
              <Label>Initial Password (min 8 chars) *</Label>
              <div className="flex gap-2">
                <Input value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} placeholder="Enter or generate temporary password..." />
                <Button type="button" variant="secondary" onClick={() => setForm({ ...form, initialPassword: generateTempPassword() })}>
                  <RefreshCw className="h-3.5 w-3.5" /> Generate
                </Button>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>Create Account</Button>
          </div>
        </div>
      </Modal>

      {/* Edit Email / Name / Role Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Account Details"
        subtitle={editTarget?.email}
      >
        <div className="space-y-3">
          <div><Label>Full Name</Label><Input value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} /></div>
          <div><Label>Registered Email Address</Label><Input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} /></div>
          <div>
            <Label>Role</Label>
            <Select value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}>
              <option value="STUDENT">Student</option>
              <option value="TEACHER">Teacher</option>
              <option value="ADMIN">Admin</option>
              <option value="WARDEN">Warden</option>
              <option value="SECURITY_GUARD">Security Guard</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button disabled={editMutation.isPending} onClick={() => editMutation.mutate()}>Save Changes</Button>
          </div>
        </div>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Account Password"
        subtitle={resetTarget ? `${resetTarget.fullName} (${resetTarget.email})` : undefined}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Setting a new password replaces the stored bcrypt hash and invalidates existing sessions immediately.
          </p>
          <div>
            <Label>New / Temporary Password (min 8 chars) *</Label>
            <div className="flex gap-2">
              <Input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter or generate password..." />
              <Button type="button" variant="secondary" onClick={() => setNewPassword(generateTempPassword())}>
                <RefreshCw className="h-3.5 w-3.5" /> Generate
              </Button>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={requireChange} onChange={(e) => setRequireChange(e.target.checked)} />
            Require user to change password on next login
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button disabled={newPassword.length < 8 || resetMutation.isPending} onClick={() => resetMutation.mutate()}>
              Save New Password
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
