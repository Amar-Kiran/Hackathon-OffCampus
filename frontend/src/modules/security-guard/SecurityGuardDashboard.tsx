import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  QrCode,
  FileCheck2,
  LogOut,
  LogIn,
  Clock,
  Shield,
  ArrowRight,
  History,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { CampusHeroBanner, ErrorState, LoadingState, StatCard, StatusBadge } from '@/components/shared/Common';
import { Card } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function SecurityGuardDashboard() {
  const { persona } = useRole();
  const guardProfileId = persona?.profileId || 'grd-1';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['security-guard-dashboard', guardProfileId],
    queryFn: async () =>
      (await api.get(`/security-guard/dashboard?guardProfileId=${guardProfileId}`)).data.data,
    refetchInterval: 15000,
  });

  if (isLoading) return <LoadingState message="Loading gate security dashboard..." />;
  if (error || !data || !data.stats) {
    return <ErrorState message={extractErrorMessage(error, 'Received unexpected security dashboard data from server.')} onRetry={refetch} />;
  }

  const { guard, dashboardContent, stats } = data;
  const recentActivity = Array.isArray(data.recentActivity) ? data.recentActivity : [];

  return (
    <div className="space-y-6">
      <CampusHeroBanner
        imageUrl={dashboardContent?.heroImageUrl || '/images/campus-hero.jpg'}
        badge={`${guard?.guardId || 'GRD-MAIN-01'} · ${guard?.gateLocation || 'Main Campus Gate'}`}
        title={`Gate Control — ${guard?.user?.fullName || 'Security Guard'}`}
        subtitle="Scan approved digital outpass QR codes to verify student exits and returns securely at the gate."
        rightSlot={
          <Link
            to="/security-guard/scan"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition-colors hover:bg-amber-400"
          >
            <QrCode className="h-5 w-5" /> Scan Outpass QR
          </Link>
        }
      />

      {/* Mobile-first prominent scan button */}
      <Link
        to="/security-guard/scan"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-navy-800 sm:hidden"
      >
        <QrCode className="h-5 w-5" /> Scan Outpass QR
      </Link>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Approved Today"
          value={stats.approvedToday}
          hint="Warden-cleared outpasses"
          icon={FileCheck2}
          tone="navy"
        />
        <StatCard
          label="Exited Today"
          value={stats.exitedToday}
          hint="Verified gate departures"
          icon={LogOut}
          tone="amber"
        />
        <StatCard
          label="Returned Today"
          value={stats.returnedToday}
          hint="Completed round trips"
          icon={LogIn}
          tone="emerald"
        />
        <StatCard
          label="Awaiting Verification"
          value={stats.awaitingVerification}
          hint={`${stats.awaitingReturn} currently outside campus`}
          icon={Clock}
          tone="sky"
        />
      </div>

      {/* Quick Actions */}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { to: '/security-guard/scan', label: 'Scan Outpass QR', desc: 'Camera-only gate scanner', icon: QrCode },
          { to: '/security-guard/history', label: 'Verification History', desc: 'Filter exits & returns', icon: History },
          { to: '/security-guard/outpasses', label: 'Outpass Details', desc: 'Search approved passes', icon: Shield },
        ].map((q) => {
          const Icon = q.icon;
          return (
            <Link
              key={q.to}
              to={q.to}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card transition-all hover:border-navy-300 hover:shadow-elevated"
            >
              <div className="rounded-lg bg-amber-50 p-2.5 text-amber-700">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{q.label}</p>
                <p className="truncate text-xs text-slate-500">{q.desc}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400" />
            </Link>
          );
        })}
      </div>

      {/* Recent Gate Verification Activity */}
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Recent Gate Verification Activity</h3>
          <Link to="/security-guard/history" className="text-xs font-semibold text-navy-700 hover:underline">
            View full history →
          </Link>
        </div>
        {recentActivity.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">No gate verifications recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Outpass</th>
                  <th className="py-2 pr-3 font-semibold">Student</th>
                  <th className="py-2 pr-3 font-semibold">Destination</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Result</th>
                  <th className="py-2 pr-3 font-semibold">Guard</th>
                  <th className="py-2 font-semibold">Verified At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentActivity.map((v: any) => (
                  <tr key={v.id}>
                    <td className="py-2.5 pr-3 font-bold text-navy-900">{v.outpass?.outpassCode || '—'}</td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{v.student?.user?.fullName || '—'}</p>
                      <p className="text-[11px] text-slate-400">{v.student?.studentId}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{v.outpass?.destination || '—'}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge status={v.verificationType} />
                    </td>
                    <td className="py-2.5 pr-3">
                      <VerificationResultBadge status={v.verificationStatus} />
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{v.verifiedByName}</td>
                    <td className="py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(v.verifiedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

const VERIFICATION_LABELS: Record<string, { label: string; style: string }> = {
  VALID: { label: 'Valid (QR)', style: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  MANUAL_VERIFIED: { label: 'Manual Verified', style: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  LATE_RETURN: { label: 'Late Return', style: 'bg-amber-100 text-amber-800 border-amber-200' },
  INVALID: { label: 'Invalid QR', style: 'bg-rose-100 text-rose-800 border-rose-200' },
  EXPIRED: { label: 'Expired QR', style: 'bg-rose-100 text-rose-800 border-rose-200' },
  EARLY_EXIT: { label: 'Early Exit Blocked', style: 'bg-amber-100 text-amber-900 border-amber-300' },
  ALREADY_EXITED: { label: 'Already Exited', style: 'bg-rose-100 text-rose-800 border-rose-200' },
  ALREADY_RETURNED: { label: 'Already Returned', style: 'bg-slate-100 text-slate-700 border-slate-300' },
  NO_EXIT_FOUND: { label: 'No Valid Exit Found', style: 'bg-rose-100 text-rose-800 border-rose-200' },
  REVOKED: { label: 'Revoked Outpass', style: 'bg-rose-100 text-rose-800 border-rose-200' },
  REJECTED: { label: 'Rejected Outpass', style: 'bg-rose-100 text-rose-800 border-rose-200' },
  CANCELLED: { label: 'Cancelled Outpass', style: 'bg-slate-100 text-slate-700 border-slate-300' },
  RATE_LIMITED: { label: 'Rate Limited', style: 'bg-rose-100 text-rose-800 border-rose-200' },
};

function VerificationResultBadge({ status }: { status?: string }) {
  const key = (status || '').toUpperCase();
  const meta = VERIFICATION_LABELS[key] || {
    label: status || 'Unknown',
    style: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${meta.style}`}>
      {meta.label}
    </span>
  );
}
