import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Search, QrCode } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function SecurityGuardOutpassesPage() {
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['guard-outpasses', search, stateFilter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (search) p.set('search', search);
      if (stateFilter) p.set('state', stateFilter);
      return (await api.get(`/security-guard/outpasses?${p.toString()}`)).data.data;
    },
  });

  if (isLoading) return <LoadingState message="Loading approved outpasses..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} />;

  const items = data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outpass Details (Read-Only)"
        description="Search Warden-approved outpasses by ID or student. Security Guards cannot approve, reject, or modify requests."
        actions={
          <Link to="/security-guard/scan">
            <Button>
              <QrCode className="h-4 w-4" /> Open QR Scanner
            </Button>
          </Link>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Outpass ID, student name/ID, or destination..."
              className="pl-9"
            />
          </div>
          <Select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="w-48">
            <option value="">All Cleared Passes</option>
            <option value="AWAITING_EXIT">Awaiting Exit</option>
            <option value="EXITED">Exited (Outside Campus)</option>
            <option value="RETURNED">Returned / Completed</option>
          </Select>
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState title="No matching approved outpasses" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((o: any) => (
            <Card key={o.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-navy-700">{o.outpassCode}</p>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900">{o.student?.fullName}</h3>
                  <p className="text-xs text-slate-500">
                    {o.student?.studentId} · {o.student?.department} · Year {o.student?.year}
                  </p>
                </div>
                <StatusBadge
                  status={
                    o.returnedAt ? 'COMPLETED' : o.exitedAt ? 'IN_PROGRESS' : 'APPROVED'
                  }
                />
              </div>
              <div className="mt-3 space-y-1 text-xs text-slate-700">
                <p><strong>Destination:</strong> {o.destination}</p>
                <p><strong>Reason:</strong> {o.reason}</p>
                <p><strong>Approved Departure:</strong> {formatDateTime(o.departureAt)}</p>
                <p><strong>Expected Return:</strong> {formatDateTime(o.expectedReturnAt)}</p>
                <p><strong>Approved By:</strong> {o.approverName}</p>
                {o.exitedAt && <p className="text-amber-700 font-semibold">Exit Recorded: {formatDateTime(o.exitedAt)}</p>}
                {o.returnedAt && <p className="text-emerald-700 font-semibold">Return Recorded: {formatDateTime(o.returnedAt)}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
