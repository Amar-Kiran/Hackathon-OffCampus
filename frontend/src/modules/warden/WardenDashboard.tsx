import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileCheck2, CheckCircle2, XCircle, MessageSquareWarning, ShieldCheck, ArrowRight } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { CampusHeroBanner, ErrorState, LoadingState, StatCard, StatusBadge } from '@/components/shared/Common';
import { Card } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function WardenDashboard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['warden-dashboard'],
    queryFn: async () => (await api.get('/warden/dashboard')).data.data,
  });

  if (isLoading) return <LoadingState message="Loading warden dashboard..." />;
  if (error || !data || !data.stats) {
    return <ErrorState message={extractErrorMessage(error, 'Received unexpected warden dashboard data from server.')} onRetry={refetch} />;
  }

  const { stats, dashboardContent } = data;
  const pendingRequests = Array.isArray(data.pendingRequests) ? data.pendingRequests : [];
  const hostelComplaints = Array.isArray(data.hostelComplaints) ? data.hostelComplaints : [];

  return (
    <div className="space-y-6">
      <CampusHeroBanner
        imageUrl={dashboardContent?.heroImageUrl || '/images/campus-hero.jpg'}
        badge="Chief Warden Office"
        title="Hostel & Outpass Command Center"
        subtitle="Review pending student outpasses, approve or reject requests, and resolve hostel complaints."
        rightSlot={
          <Link
            to="/warden/monitoring"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy-900 shadow-sm hover:bg-slate-100"
          >
            <ShieldCheck className="h-4 w-4" /> Monitor Outpasses
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pending Outpasses" value={stats.pendingOutpasses} hint="Awaiting approval" icon={FileCheck2} tone="amber" />
        <StatCard label="Approved Outpasses" value={stats.approvedOutpasses} hint="Active digital passes" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Rejected Outpasses" value={stats.rejectedOutpasses} hint="With recorded reasons" icon={XCircle} tone="rose" />
        <StatCard label="Open Hostel Complaints" value={stats.hostelComplaintsOpen} hint="Requires follow-up" icon={MessageSquareWarning} tone="sky" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Pending Outpass Queue</h3>
            <Link to="/warden/outpasses" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
              Review all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {pendingRequests.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">All outpass requests have been processed.</p>
          ) : (
            <div className="space-y-3">
              {pendingRequests.slice(0, 5).map((op: any) => (
                <div key={op.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {op.student?.user?.fullName}{' '}
                        <span className="text-xs font-normal text-slate-500">({op.student?.studentId})</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        <strong>{op.destination}</strong> — {op.reason}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Depart: {formatDateTime(op.departureAt)} · Return: {formatDateTime(op.expectedReturnAt)}
                      </p>
                    </div>
                    <StatusBadge status={op.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Hostel Complaints</h3>
            <Link to="/warden/complaints" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
              Manage <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-3">
            {hostelComplaints.slice(0, 5).map((c: any) => (
              <div key={c.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">{c.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {c.complaintCode} · {c.location}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
