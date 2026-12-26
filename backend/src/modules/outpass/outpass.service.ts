import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { createNotificationsForRoles, createNotificationsForUsers } from '../notifications/notifications.service';

export interface OutpassPolicy {
  institutionTimezone: string;
  earlyGraceMinutes: number;
  maxDurationHours: number;
  overdueGraceMinutes: number;
  allowLateApproval: boolean;
  allowAlternateWarden: boolean;
  requireReturnScan: boolean;
  maxInvalidScansPerWindow: number;
  invalidScanWindowSeconds: number;
  notifyAdminOnOverdue: boolean;
}

const DEFAULT_POLICY: OutpassPolicy = {
  institutionTimezone: 'Asia/Kolkata',
  earlyGraceMinutes: 60,
  maxDurationHours: 240, // 10 days max default
  overdueGraceMinutes: 0,
  allowLateApproval: false,
  allowAlternateWarden: true,
  requireReturnScan: true,
  maxInvalidScansPerWindow: 15,
  invalidScanWindowSeconds: 300,
  notifyAdminOnOverdue: true,
};

/**
 * Returns YYYY-MM-DD for a given Date in the configured institutional IANA timezone.
 */
export function getDateStringInTimezone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

export function getTodayInTimezone(timeZone: string): string {
  return getDateStringInTimezone(new Date(), timeZone);
}

let cachedPolicy: { value: OutpassPolicy; expiresAt: number } | null = null;

export function invalidateOutpassPolicyCache() {
  cachedPolicy = null;
}

export async function getOutpassPolicy(): Promise<OutpassPolicy> {
  if (cachedPolicy && Date.now() < cachedPolicy.expiresAt) return cachedPolicy.value;

  const map = new Map<string, string>();
  try {
    if (getDataMode() === 'demo-fallback') {
      for (const s of demoStore.platformSettings) map.set(s.key, s.value);
    } else {
      const rows = await prisma.platformSetting.findMany({
        where: { category: 'outpass' },
        select: { key: true, value: true },
      });
      for (const r of rows) map.set(r.key, r.value);
    }
  } catch {
    // Fall back to safe defaults if settings table query fails momentarily
  }

  const num = (key: string, fallback: number, min = 0) => {
    const raw = map.get(key);
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= min ? parsed : fallback;
  };
  const bool = (key: string, fallback: boolean) => {
    const raw = map.get(key);
    if (raw === undefined) return fallback;
    return raw.toLowerCase() === 'true' || raw === '1';
  };

  const tz = (map.get('institution_timezone') || DEFAULT_POLICY.institutionTimezone).trim() || 'Asia/Kolkata';

  const policy: OutpassPolicy = {
    institutionTimezone: tz,
    earlyGraceMinutes: num('outpass_early_grace_min', DEFAULT_POLICY.earlyGraceMinutes, 0),
    maxDurationHours: num('outpass_max_duration_hours', DEFAULT_POLICY.maxDurationHours, 1),
    overdueGraceMinutes: num('outpass_overdue_grace_min', DEFAULT_POLICY.overdueGraceMinutes, 0),
    allowLateApproval: bool('outpass_allow_late_approval', DEFAULT_POLICY.allowLateApproval),
    allowAlternateWarden: bool('outpass_alternate_warden_enabled', DEFAULT_POLICY.allowAlternateWarden),
    requireReturnScan: bool('outpass_require_return_scan', DEFAULT_POLICY.requireReturnScan),
    maxInvalidScansPerWindow: num('outpass_rate_limit_max_invalid', DEFAULT_POLICY.maxInvalidScansPerWindow, 3),
    invalidScanWindowSeconds: num('outpass_rate_limit_window_sec', DEFAULT_POLICY.invalidScanWindowSeconds, 30),
    notifyAdminOnOverdue: bool('outpass_notify_admin_overdue', DEFAULT_POLICY.notifyAdminOnOverdue),
  };

  cachedPolicy = { value: policy, expiresAt: Date.now() + 30_000 };
  return policy;
}

// ---------------------------------------------------------------------------
// Per-user sliding-window rate limiter for repeated invalid QR scans
// ---------------------------------------------------------------------------
const invalidScanBuckets = new Map<string, number[]>();

export function checkInvalidScanRateLimit(actorKey: string, policy: OutpassPolicy): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowMs = policy.invalidScanWindowSeconds * 1000;
  const recent = (invalidScanBuckets.get(actorKey) || []).filter((t) => now - t < windowMs);
  invalidScanBuckets.set(actorKey, recent);
  if (recent.length >= policy.maxInvalidScansPerWindow) {
    const oldest = recent[0];
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordInvalidScanAttempt(actorKey: string) {
  const recent = invalidScanBuckets.get(actorKey) || [];
  recent.push(Date.now());
  invalidScanBuckets.set(actorKey, recent);
}

export function clearInvalidScanAttempts(actorKey: string) {
  invalidScanBuckets.delete(actorKey);
}

// Safe token masking so raw QR tokens never appear in logs
export function redactQrForLog(raw?: string | null): string {
  if (!raw) return '<empty>';
  if (raw.length <= 10) return '<redacted>';
  return `${raw.slice(0, 4)}...<redacted>`;
}

// ---------------------------------------------------------------------------
// Non-destructive Audit & Status History Writers (work with Prisma tx or root)
// ---------------------------------------------------------------------------
export async function recordOutpassAudit(
  client: any,
  input: {
    outpassRequestId: string;
    action: string;
    previousState?: string | null;
    newState?: string | null;
    actorUserId?: string | null;
    actorRole?: string | null;
    reason?: string | null;
    verificationMethod?: string | null;
    metadata?: Record<string, unknown> | null;
  }
) {
  if (getDataMode() === 'demo-fallback') return;
  try {
    await client.outpassAuditLog.create({
      data: {
        outpassRequestId: input.outpassRequestId,
        action: input.action,
        previousState: input.previousState ?? null,
        newState: input.newState ?? null,
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorRole ?? null,
        reason: input.reason ?? null,
        verificationMethod: input.verificationMethod ?? null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
  } catch (err) {
    console.warn('[Campus360] OutpassAuditLog write skipped:', err instanceof Error ? err.message : err);
  }
}

export async function recordOutpassStatusHistory(
  client: any,
  input: {
    outpassRequestId: string;
    previousStatus?: string | null;
    newStatus: string;
    changedById?: string | null;
    changedByRole?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown> | null;
  }
) {
  if (getDataMode() === 'demo-fallback') return;
  try {
    await client.outpassStatusHistory.create({
      data: {
        outpassRequestId: input.outpassRequestId,
        previousStatus: (input.previousStatus as any) ?? null,
        newStatus: input.newStatus as any,
        changedById: input.changedById ?? null,
        changedByRole: input.changedByRole ?? null,
        reason: input.reason ?? null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
  } catch (err) {
    console.warn('[Campus360] OutpassStatusHistory write skipped:', err instanceof Error ? err.message : err);
  }
}

// ---------------------------------------------------------------------------
// Idempotent Overdue Monitoring Job
// - Marks EXITED passes past expectedReturnAt + grace as isOverdue=true
// - Never auto-marks a student as returned/completed
// - Deduplicates alerts via Notification.dedupeKey + overdueAlertedAt
// ---------------------------------------------------------------------------
let overdueJobRunning = false;
let overdueTimer: NodeJS.Timeout | null = null;

export async function runOverdueMonitor(): Promise<{ newlyFlagged: number; checkedAt: string }> {
  const checkedAt = new Date().toISOString();
  if (overdueJobRunning) return { newlyFlagged: 0, checkedAt };
  overdueJobRunning = true;

  try {
    if (getDataMode() === 'demo-fallback') {
      const policy = await getOutpassPolicy();
      const cutoff = Date.now() - policy.overdueGraceMinutes * 60_000;
      let newlyFlagged = 0;
      for (const op of demoStore.outpasses as any[]) {
        if (op.deletedAt || op.status !== 'EXITED' || op.returnedAt) continue;
        if (new Date(op.expectedReturnAt).getTime() < cutoff && !op.isOverdue) {
          op.isOverdue = true;
          op.overdueSince = checkedAt;
          op.overdueAlertedAt = checkedAt;
          newlyFlagged++;
        }
      }
      return { newlyFlagged, checkedAt };
    }

    const policy = await getOutpassPolicy();
    const now = new Date();
    const cutoff = new Date(now.getTime() - policy.overdueGraceMinutes * 60_000);

    const overduePasses = await prisma.outpassRequest.findMany({
      where: {
        deletedAt: null,
        status: 'EXITED',
        returnedAt: null,
        returnVerifiedAt: null,
        expectedReturnAt: { lt: cutoff },
        isOverdue: false,
      },
      include: {
        studentProfile: {
          include: { user: { select: { id: true, fullName: true } } },
        },
      },
      take: 100,
    });

    let newlyFlagged = 0;
    for (const op of overduePasses) {
      // Atomic guard: only one scheduler/worker flags and alerts a given outpass
      const claimed = await prisma.outpassRequest.updateMany({
        where: { id: op.id, status: 'EXITED', isOverdue: false, returnedAt: null },
        data: { isOverdue: true, overdueSince: now, overdueAlertedAt: now },
      });
      if (claimed.count === 0) continue;
      newlyFlagged++;

      await recordOutpassAudit(prisma, {
        outpassRequestId: op.id,
        action: 'OUTPASS_OVERDUE',
        previousState: 'EXITED',
        newState: 'EXITED (OVERDUE)',
        actorRole: 'SYSTEM',
        reason: `Expected return time (${op.expectedReturnAt.toISOString()}) passed without recorded return.`,
      });

      const dedupeBase = `overdue:${op.id}`;
      const studentName = op.studentProfile?.user?.fullName || 'Student';
      const lateMin = Math.max(1, Math.round((now.getTime() - op.expectedReturnAt.getTime()) / 60_000));

      if (op.studentProfile?.userId) {
        await createNotificationsForUsers([op.studentProfile.userId], {
          title: `Overdue Outpass: ${op.outpassCode}`,
          message: `Your return time has passed by ${lateMin} min. Please return immediately and report to campus security.`,
          category: 'OUTPASS_OVERDUE',
          linkPath: '/student/outpass',
          outpassRequestId: op.id,
          dedupeKey: `${dedupeBase}:student`,
        });
      }

      const staffRoles: Array<'WARDEN' | 'ADMIN'> = policy.notifyAdminOnOverdue ? ['WARDEN', 'ADMIN'] : ['WARDEN'];
      await createNotificationsForRoles(staffRoles, {
        title: `OVERDUE Alert: ${studentName} (${op.outpassCode})`,
        message: `Expected return passed by ${lateMin} min (destination: ${op.destination}). No return scan recorded yet.`,
        category: 'OUTPASS_OVERDUE',
        module: 'outpass',
        outpassRequestId: op.id,
        dedupeKey: `${dedupeBase}:staff`,
      });
    }

    return { newlyFlagged, checkedAt };
  } catch (err) {
    console.warn('[Campus360] Overdue monitor cycle skipped:', err instanceof Error ? err.message : err);
    return { newlyFlagged: 0, checkedAt };
  } finally {
    overdueJobRunning = false;
  }
}

export function startOverdueScheduler(intervalMs = 60_000) {
  if (overdueTimer || process.env.NODE_ENV === 'test' || process.env.VERCEL) return;
  // Delay initial run slightly so DB startup completes cleanly
  setTimeout(() => {
    void runOverdueMonitor();
  }, 8_000);
  overdueTimer = setInterval(() => {
    void runOverdueMonitor();
  }, intervalMs);
  overdueTimer.unref?.();
  console.log(`[Campus360] Outpass overdue monitor scheduled every ${Math.round(intervalMs / 1000)}s`);
}

export function stopOverdueScheduler() {
  if (overdueTimer) {
    clearInterval(overdueTimer);
    overdueTimer = null;
  }
}
