import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Shield } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared/Common';
import { ChangePasswordCard } from '@/components/shared/ChangePasswordCard';
import { Button, Card, Input, Label } from '@/components/ui/Primitives';

export function SecurityGuardProfilePage() {
  const { persona, selectRole } = useRole();
  const guardId = persona?.profileId || 'grd-1';
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['guard-profile', guardId],
    queryFn: async () => (await api.get(`/security-guard/profile/${guardId}`)).data.data,
  });

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    gateLocation: '',
    shift: '',
  });

  useEffect(() => {
    if (data) {
      setForm({
        fullName: data.user?.fullName || '',
        phone: data.user?.phone || '',
        gateLocation: data.gateLocation || '',
        shift: data.shift || '',
      });
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => (await api.put(`/security-guard/profile/${guardId}`, form)).data,
    onSuccess: (res) => {
      notify(res.message || 'Profile updated!', 'success');
      selectRole('SECURITY_GUARD', {
        displayName: form.fullName || persona?.displayName,
        subtitle: `${form.gateLocation} · ${data.guardId}`,
      });
      queryClient.invalidateQueries({ queryKey: ['guard-profile', guardId] });
      queryClient.invalidateQueries({ queryKey: ['security-guard-dashboard', guardId] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading guard profile..." />;
  if (error || !data) return <ErrorState message={extractErrorMessage(error)} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Guard Profile"
        description="View your badge assignment and update permitted contact and shift information."
      />
      <Card className="max-w-2xl p-6">
        <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500 text-slate-950">
            <Shield className="h-9 w-9" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{data.user?.fullName}</h3>
            <p className="text-xs text-slate-500">
              {data.guardId} · Badge: {data.badgeNumber || 'SG-104'}
            </p>
            <p className="text-xs text-slate-400">{data.user?.email}</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Full Name</Label>
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <Label>Phone Number</Label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <Label>Assigned Gate Location</Label>
            <Input value={form.gateLocation} onChange={(e) => setForm({ ...form, gateLocation: e.target.value })} />
          </div>
          <div>
            <Label>Shift Schedule</Label>
            <Input value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} />
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="h-4 w-4" /> Save Profile
          </Button>
        </div>
      </Card>
      <ChangePasswordCard />
    </div>
  );
}
