import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, UserCircle2 } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { ErrorState, LoadingState, PageHeader } from '@/components/shared/Common';
import { ChangePasswordCard } from '@/components/shared/ChangePasswordCard';
import { Button, Card, Input, Label } from '@/components/ui/Primitives';

export function StudentProfilePage() {
  const { persona, selectRole } = useRole();
  const studentId = persona?.profileId || 'stu-1';
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['student-profile', studentId],
    queryFn: async () => (await api.get(`/students/${studentId}`)).data.data,
  });

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    hostelBlock: '',
    hostelRoom: '',
    guardianName: '',
    guardianPhone: '',
    bloodGroup: '',
    address: '',
  });

  useEffect(() => {
    if (data) {
      setForm({
        fullName: data.user?.fullName || '',
        phone: data.user?.phone || '',
        hostelBlock: data.hostelBlock || '',
        hostelRoom: data.hostelRoom || '',
        guardianName: data.guardianName || '',
        guardianPhone: data.guardianPhone || '',
        bloodGroup: data.bloodGroup || '',
        address: data.address || '',
      });
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => (await api.put(`/students/${studentId}`, form)).data,
    onSuccess: (res) => {
      notify(res.message || 'Profile updated!', 'success');
      if (form.fullName) selectRole('STUDENT', { displayName: form.fullName });
      queryClient.invalidateQueries({ queryKey: ['student-profile', studentId] });
      queryClient.invalidateQueries({ queryKey: ['student-dashboard', studentId] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading student profile..." />;
  if (error || !data) return <ErrorState message={extractErrorMessage(error)} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Profile"
        description="View your academic record and update your personal contact details."
      />
      <Card className="max-w-3xl p-6">
        <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-900 text-white">
            <UserCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{data.user?.fullName}</h3>
            <p className="text-xs text-slate-500">
              {data.studentId} · {data.department?.name} · Year {data.year} (Sem {data.semester})
            </p>
            <p className="text-xs text-slate-400">{data.user?.email}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label>Full Name</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Phone Number</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Hostel Block</Label><Input value={form.hostelBlock} onChange={(e) => setForm({ ...form, hostelBlock: e.target.value })} /></div>
          <div><Label>Hostel Room</Label><Input value={form.hostelRoom} onChange={(e) => setForm({ ...form, hostelRoom: e.target.value })} /></div>
          <div><Label>Guardian Name</Label><Input value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} /></div>
          <div><Label>Guardian Phone</Label><Input value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} /></div>
          <div><Label>Blood Group</Label><Input value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} /></div>
          <div><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        </div>

        <div className="mt-6 flex justify-end">
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="h-4 w-4" /> Save Profile Changes
          </Button>
        </div>
      </Card>
      <ChangePasswordCard />
    </div>
  );
}

export function TeacherProfilePage() {
  const { persona, selectRole } = useRole();
  const teacherId = persona?.profileId || 'tch-1';
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['teacher-dashboard', teacherId],
    queryFn: async () => (await api.get(`/teachers/${teacherId}/dashboard`)).data.data.teacher,
  });

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    designation: '',
    officeRoom: '',
    specialization: '',
  });

  useEffect(() => {
    if (data) {
      setForm({
        fullName: data.user?.fullName || '',
        phone: data.user?.phone || '',
        designation: data.designation || '',
        officeRoom: data.officeRoom || '',
        specialization: data.specialization || '',
      });
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () => (await api.put(`/teachers/${teacherId}`, form)).data,
    onSuccess: (res) => {
      notify(res.message || 'Faculty profile updated!', 'success');
      if (form.fullName) selectRole('TEACHER', { displayName: form.fullName });
      queryClient.invalidateQueries({ queryKey: ['teacher-dashboard', teacherId] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading faculty profile..." />;
  if (error || !data) return <ErrorState message={extractErrorMessage(error)} />;

  return (
    <div className="space-y-6">
      <PageHeader title="Teacher Profile" description="Manage your faculty details and office information." />
      <Card className="max-w-3xl p-6">
        <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-700 text-white">
            <UserCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{data.user?.fullName}</h3>
            <p className="text-xs text-slate-500">
              {data.employeeId} · {data.department?.name}
            </p>
            <p className="text-xs text-slate-400">{data.user?.email}</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label>Full Name</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
          <div><Label>Office Room</Label><Input value={form.officeRoom} onChange={(e) => setForm({ ...form, officeRoom: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Specialization</Label><Input value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} /></div>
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

export function WardenProfilePage() {
  const { persona } = useRole();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Warden Profile & Account Settings"
        description="View your account information and change your login password."
      />
      <Card className="max-w-3xl p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-700 text-white">
            <UserCircle2 className="h-9 w-9" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{persona?.displayName}</h3>
            <p className="text-xs text-slate-500">{persona?.subtitle}</p>
            <p className="text-xs text-slate-400">{persona?.email}</p>
          </div>
        </div>
      </Card>
      <ChangePasswordCard />
    </div>
  );
}
