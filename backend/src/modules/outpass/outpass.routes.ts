import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { generateCode, sendSuccess } from '../../utils/apiResponse';
import { decryptQrToken, encryptQrToken } from '../../utils/crypto';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { generateRawToken, hashToken, renderQrDataUrl } from '../../utils/qr';
import { createNotificationsForRoles, createNotificationsForUsers } from '../notifications/notifications.service';
import {
  checkInvalidScanRateLimit,
  clearInvalidScanAttempts,
  getDateStringInTimezone,
  getOutpassPolicy,
  getTodayInTimezone,
  recordInvalidScanAttempt,
  recordOutpassAudit,
  recordOutpassStatusHistory,
  redactQrForLog,
  runOverdueMonitor,
} from './outpass.service';

const router = Router();

// ---------------------------------------------------------------------------
// Zod Validation Schemas
// ---------------------------------------------------------------------------
const EXCEPTION_TYPES = [
  'NO_SMARTPHONE',
  'DEAD_BATTERY',
  'LOST_PHONE',
  'MEDICAL_EMERGENCY',
  'WARDEN_UNAVAILABLE',
  'ALTERNATIVE_GATE',
  'QR_UNREADABLE',
  'FORGOT_EXIT_CONFIRM',
  'FORGOT_RETURN_CONFIRM',
  'LATE_RETURN',
  'ASSISTED_RETURN',
  'OTHER',
] as const;

const createOutpassSchema = z.object({
  studentProfileId: z.string().min(1).optional(),
  reason: z.string().trim().min(5, 'Please provide a clear reason (at least 5 characters).').max(400, 'Reason cannot exceed 400 characters.'),
  destination: z.string().trim().min(2, 'Destination is required (at least 2 characters).').max(200, 'Destination cannot exceed 200 characters.'),
  departureAt: z.string().min(1, 'Departure date/time is required.'),
  expectedReturnAt: z.string().min(1, 'Expected return date/time is required.'),
  remarks: z.string().trim().max(400).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

const editOutpassSchema = z.object({
  reason: z.string().trim().min(5).max(400).optional(),
  destination: z.string().trim().min(2).max(200).optional(),
  departureAt: z.string().min(1).optional(),
  expectedReturnAt: z.string().min(1).optional(),
  remarks: z.string().trim().max(400).optional(),
});

const decisionSchema = z.object({
  approverUserId: z.string().optional(),
  remarks: z.string().trim().max(400).optional(),
  isAlternate: z.boolean().optional(),
});

const rejectSchema = z.object({
  approverUserId: z.string().optional(),
  reason: z.string().trim().min(5, 'A rejection reason is mandatory (at least 5 characters).').max(400),
});

const cancelOrRevokeSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a reason.').max(400).optional(),
});

const emergencyApproveSchema = z.object({
  studentProfileId: z.string().min(1, 'Student is required.'),
  reason: z.string().trim().min(5).max(400),
  destination: z.string().trim().min(2).max(200),
  departureAt: z.string().min(1).optional(),
  expectedReturnAt: z.string().min(1),
  emergencyReason: z.string().trim().min(5, 'Mandatory emergency justification required.').max(400),
  exceptionType: z.enum(EXCEPTION_TYPES).default('MEDICAL_EMERGENCY'),
  remarks: z.string().trim().max(400).optional(),
});

const verifyQrSchema = z.object({
  qrData: z.string().trim().min(3, 'Scan or enter a valid Outpass QR code or ID.').max(600),
  expectedType: z.enum(['EXIT', 'RETURN', 'AUTO']).optional().default('AUTO'),
  gateLocation: z.string().trim().max(120).optional(),
  logAttempt: z.boolean().optional().default(true),
});

const confirmGateSchema = z.object({
  notes: z.string().trim().max(300).optional(),
  gateLocation: z.string().trim().max(120).optional(),
  verificationMethod: z.enum(['QR', 'MANUAL', 'ASSISTED_RETURN', 'ADMIN_CORRECTION']).optional().default('QR'),
  identityChecked: z.boolean().optional().default(true),
  exceptionType: z.enum(EXCEPTION_TYPES).optional(),
  exceptionReason: z.string().trim().max(400).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

const investigationSchema = z.object({
  remarks: z.string().trim().min(3, 'Investigation remark is required.').max(500),
  exceptionType: z.enum(EXCEPTION_TYPES).optional(),
});

const correctionSchema = z.object({
  targetVerificationId: z.string().optional().nullable(),
  correctionType: z.enum([
    'EXIT_TIME_CORRECTION',
    'RETURN_TIME_CORRECTION',
    'ASSISTED_RETURN_RECORD',
    'STATUS_CORRECTION',
    'ACCIDENTAL_EXIT_NOTE',
    'GATE_CORRECTION',
    'OTHER',
  ]),
  previousValue: z.string().max(300).optional().nullable(),
  newValue: z.string().trim().min(1, 'New value is required.').max(300),
  reason: z.string().trim().min(5, 'Mandatory correction reason required (at least 5 characters).').max(500),
  actualReturnAt: z.string().optional(),
  gateLocation: z.string().max(120).optional(),
  markCompleted: z.boolean().optional().default(false),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function parseScannedQr(rawInput: string): {
  kind?: 'OUT_SCAN' | 'IN_SCAN';
  token?: string;
  outpassCode?: string;
} {
  const raw = rawInput.trim();
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      return {
        kind: parsed.kind === 'IN_SCAN' ? 'IN_SCAN' : parsed.kind === 'OUT_SCAN' ? 'OUT_SCAN' : undefined,
        token: parsed.token ? String(parsed.token) : undefined,
        outpassCode: parsed.outpassCode ? String(parsed.outpassCode) : undefined,
      };
    } catch {
      return { token: raw };
    }
  }
  if (raw.startsWith('out_')) return { kind: 'OUT_SCAN', token: raw };
  if (raw.startsWith('in_')) return { kind: 'IN_SCAN', token: raw };
  return { outpassCode: raw };
}

function validateOutpassDates(
  depStr: string,
  retStr: string,
  maxDurationHours: number,
  options?: { allowPastDeparture?: boolean; requireSameDay?: boolean; institutionTimezone?: string }
) {
  const depDate = new Date(depStr);
  const retDate = new Date(retStr);
  if (Number.isNaN(depDate.getTime()) || Number.isNaN(retDate.getTime())) {
    throw new AppError('Invalid departure or expected return date/time.', 400);
  }
  if (retDate.getTime() <= depDate.getTime()) {
    throw new AppError('Expected return time must be strictly after departure time.', 400);
  }
  const now = Date.now();
  // Same-day departure enforcement using server time converted to institutional timezone
  if (options?.requireSameDay) {
    const tz = options.institutionTimezone || 'Asia/Kolkata';
    const todayStr = getTodayInTimezone(tz);
    const depDayStr = getDateStringInTimezone(depDate, tz);
    if (depDayStr !== todayStr) {
      throw new AppError(
        `Outpass departure date must be today (${todayStr}, ${tz}). Past and future departure dates are not permitted.`,
        400
      );
    }
  }
  // 5-minute clock-skew grace on submission
  if (!options?.allowPastDeparture && depDate.getTime() < now - 5 * 60_000) {
    throw new AppError('Departure date/time cannot be in the past.', 400);
  }
  const durationHours = (retDate.getTime() - depDate.getTime()) / (60 * 60_000);
  if (durationHours > maxDurationHours) {
    throw new AppError(`Outpass duration cannot exceed ${maxDurationHours} hours per campus policy.`, 400);
  }
  return { depDate, retDate };
}

// Strip sensitive token hashes/ciphertexts and render only the currently active stage QR
async function formatOutpassForClient(op: any, includeQr = true) {
  const {
    exitTokenHash: _eh,
    exitTokenEnc,
    returnTokenHash: _rh,
    returnTokenEnc,
    verificationToken: _vt,
    ...safe
  } = op;

  let exitQrDataUrl: string | null = null;
  let returnQrDataUrl: string | null = null;
  let activeQrStage: 'OUT_SCAN' | 'IN_SCAN' | 'NONE' = 'NONE';
  let displayToken: string | null = null;

  const isExpired =
    op.status === 'APPROVED' &&
    !op.exitVerifiedAt &&
    !op.exitedAt &&
    new Date(op.expectedReturnAt).getTime() < Date.now();

  const isOverdueLive =
    Boolean(op.isOverdue) ||
    (op.status === 'EXITED' && !op.returnedAt && new Date(op.expectedReturnAt).getTime() < Date.now());

  if (op.status === 'APPROVED' && !op.deletedAt && !op.revokedAt && !op.exitTokenUsedAt && !op.exitedAt && !isExpired) {
    activeQrStage = 'OUT_SCAN';
    if (includeQr) {
      const rawExit = decryptQrToken(exitTokenEnc);
      if (rawExit) {
        displayToken = rawExit;
        // Minimal payload — ZERO sensitive student details encoded in QR
        exitQrDataUrl = await renderQrDataUrl(
          JSON.stringify({ v: 2, kind: 'OUT_SCAN', outpassCode: op.outpassCode, token: rawExit })
        );
      }
    }
  } else if (op.status === 'EXITED' && !op.deletedAt && !op.returnTokenUsedAt && !op.returnedAt) {
    activeQrStage = 'IN_SCAN';
    if (includeQr) {
      const rawReturn = decryptQrToken(returnTokenEnc);
      if (rawReturn) {
        displayToken = rawReturn;
        returnQrDataUrl = await renderQrDataUrl(
          JSON.stringify({ v: 2, kind: 'IN_SCAN', outpassCode: op.outpassCode, token: rawReturn })
        );
      }
    }
  }

  return {
    ...safe,
    isExpired,
    isOverdue: isOverdueLive,
    activeQrStage,
    exitQrDataUrl,
    returnQrDataUrl,
    qrDataUrl: exitQrDataUrl || returnQrDataUrl,
    activeStageToken: displayToken,
  };
}

function evaluateTwoStageScan(
  op: any,
  scanned: { kind?: 'OUT_SCAN' | 'IN_SCAN'; token?: string; outpassCode?: string },
  expectedType: 'EXIT' | 'RETURN' | 'AUTO',
  now: Date,
  earlyGraceMinutes = 60
): {
  valid: boolean;
  verificationStatus:
    | 'VALID'
    | 'INVALID'
    | 'EXPIRED'
    | 'CANCELLED'
    | 'REJECTED'
    | 'REVOKED'
    | 'EARLY_EXIT'
    | 'LATE_RETURN'
    | 'ALREADY_EXITED'
    | 'ALREADY_RETURNED'
    | 'NO_EXIT_FOUND';
  recommendedAction: 'EXIT' | 'RETURN' | 'NONE';
  stage: 'OUT_SCAN' | 'IN_SCAN' | 'NONE';
  isLateReturn?: boolean;
  lateMinutes?: number;
  message: string;
} {
  if (op.deletedAt) {
    return {
      valid: false,
      verificationStatus: 'CANCELLED',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: 'This outpass has been archived/deleted and is no longer valid.',
    };
  }
  if (op.revokedAt && op.status !== 'EXITED') {
    return {
      valid: false,
      verificationStatus: 'REVOKED',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: `Outpass approval was revoked${op.revokeReason ? `: ${op.revokeReason}` : ''}. Do not authorize exit.`,
    };
  }
  if (op.status === 'CANCELLED') {
    return {
      valid: false,
      verificationStatus: 'CANCELLED',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: 'Outpass cancelled. Do not authorize exit.',
    };
  }
  if (op.status === 'REJECTED') {
    return {
      valid: false,
      verificationStatus: 'REJECTED',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: 'Outpass was rejected by the Warden. Do not authorize exit.',
    };
  }
  if (op.status === 'PENDING') {
    return {
      valid: false,
      verificationStatus: 'INVALID',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: op.reapprovalRequired
        ? 'Outpass was modified after approval and requires Warden reapproval. Do not authorize exit.'
        : 'Outpass is still pending Warden approval. No QR issued yet.',
    };
  }

  const tokenHash = scanned.token ? hashToken(scanned.token) : null;
  const matchedExitToken = Boolean(tokenHash && op.exitTokenHash && tokenHash === op.exitTokenHash);
  const matchedReturnToken = Boolean(tokenHash && op.returnTokenHash && tokenHash === op.returnTokenHash);

  if (scanned.token && !matchedExitToken && !matchedReturnToken) {
    return {
      valid: false,
      verificationStatus: 'INVALID',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: 'Invalid, forged, modified, or revoked outpass QR token.',
    };
  }

  if (op.status === 'RETURNED' || op.status === 'COMPLETED' || op.returnedAt || op.returnTokenUsedAt) {
    return {
      valid: false,
      verificationStatus: 'ALREADY_RETURNED',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: 'Both scans completed — this outpass has already been used for exit and return.',
    };
  }

  const earlyGraceMs = earlyGraceMinutes * 60_000;

  // Case 1: Explicit IN_SCAN token scanned
  if (matchedReturnToken || scanned.kind === 'IN_SCAN') {
    if (op.status !== 'EXITED' && !op.exitedAt && !op.exitVerifiedAt) {
      return {
        valid: false,
        verificationStatus: 'NO_EXIT_FOUND',
        recommendedAction: 'NONE',
        stage: 'IN_SCAN',
        message: 'Return blocked: no valid campus exit record exists for this outpass.',
      };
    }
    if (op.returnTokenUsedAt || op.returnedAt) {
      return {
        valid: false,
        verificationStatus: 'ALREADY_RETURNED',
        recommendedAction: 'NONE',
        stage: 'IN_SCAN',
        message: 'IN-SCAN QR has already been consumed. Duplicate return rejected.',
      };
    }
    if (expectedType === 'EXIT') {
      return {
        valid: false,
        verificationStatus: 'INVALID',
        recommendedAction: 'NONE',
        stage: 'IN_SCAN',
        message: 'This is an IN-SCAN (return) QR code. Switch scanner mode to Return or Auto.',
      };
    }
    const diffMin = Math.round((now.getTime() - new Date(op.expectedReturnAt).getTime()) / 60_000);
    const late = diffMin > 0;
    return {
      valid: true,
      verificationStatus: late ? 'LATE_RETURN' : 'VALID',
      recommendedAction: 'RETURN',
      stage: 'IN_SCAN',
      isLateReturn: late,
      lateMinutes: late ? diffMin : 0,
      message: late
        ? `Valid IN-SCAN QR — LATE RETURN (${diffMin} min past expected return). Verify identity & confirm to mark Completed.`
        : 'Valid IN-SCAN QR! Verify identity & confirm student return to campus.',
    };
  }

  // Case 2: Explicit OUT_SCAN token scanned
  if (matchedExitToken || scanned.kind === 'OUT_SCAN') {
    if (op.exitTokenUsedAt || op.exitedAt || op.status === 'EXITED') {
      return {
        valid: false,
        verificationStatus: 'ALREADY_EXITED',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message:
          'OUT-SCAN QR is INVALID — already used for campus exit. Student must present the IN-SCAN QR to return.',
      };
    }
    if (expectedType === 'RETURN') {
      return {
        valid: false,
        verificationStatus: 'NO_EXIT_FOUND',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'No exit record found yet. Complete OUT-SCAN exit verification before return.',
      };
    }
    const dep = new Date(op.departureAt).getTime();
    const ret = new Date(op.expectedReturnAt).getTime();
    if (now.getTime() > ret) {
      return {
        valid: false,
        verificationStatus: 'EXPIRED',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'OUT-SCAN QR expired — expected return time has already passed.',
      };
    }
    if (now.getTime() < dep - earlyGraceMs) {
      return {
        valid: false,
        verificationStatus: 'EARLY_EXIT',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: `Too early for exit — permitted up to ${earlyGraceMinutes} minutes before approved departure time.`,
      };
    }
    return {
      valid: true,
      verificationStatus: 'VALID',
      recommendedAction: 'EXIT',
      stage: 'OUT_SCAN',
      message: 'Valid OUT-SCAN QR! Check student ID and explicitly confirm exit.',
    };
  }

  // Case 3: Lookup by Outpass ID (no-camera / manual fallback)
  if (op.status === 'APPROVED' && !op.exitedAt && !op.exitTokenUsedAt) {
    if (expectedType === 'RETURN') {
      return {
        valid: false,
        verificationStatus: 'NO_EXIT_FOUND',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'No exit record found yet. Complete exit verification before return.',
      };
    }
    const dep = new Date(op.departureAt).getTime();
    const ret = new Date(op.expectedReturnAt).getTime();
    if (now.getTime() > ret) {
      return {
        valid: false,
        verificationStatus: 'EXPIRED',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'Outpass expired — expected return time has already passed.',
      };
    }
    if (now.getTime() < dep - earlyGraceMs) {
      return {
        valid: false,
        verificationStatus: 'EARLY_EXIT',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: `Too early for exit — permitted up to ${earlyGraceMinutes} minutes before approved departure time.`,
      };
    }
    return {
      valid: true,
      verificationStatus: 'VALID',
      recommendedAction: 'EXIT',
      stage: 'OUT_SCAN',
      message: 'Valid approved outpass (OUT-SCAN stage). Check student ID and confirm exit.',
    };
  }

  if (op.status === 'EXITED' && !op.returnedAt && !op.returnTokenUsedAt) {
    if (expectedType === 'EXIT') {
      return {
        valid: false,
        verificationStatus: 'ALREADY_EXITED',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'OUT-SCAN already completed. Switch to Return (IN-SCAN) to verify student return.',
      };
    }
    const diffMin = Math.round((now.getTime() - new Date(op.expectedReturnAt).getTime()) / 60_000);
    const late = diffMin > 0;
    return {
      valid: true,
      verificationStatus: late ? 'LATE_RETURN' : 'VALID',
      recommendedAction: 'RETURN',
      stage: 'IN_SCAN',
      isLateReturn: late,
      lateMinutes: late ? diffMin : 0,
      message: late
        ? `Valid IN-SCAN stage — LATE RETURN (${diffMin} min past expected return).`
        : 'Valid IN-SCAN stage! Check student ID and confirm return.',
    };
  }

  return {
    valid: false,
    verificationStatus: 'INVALID',
    recommendedAction: 'NONE',
    stage: 'NONE',
    message: `Outpass cannot be verified (current status: ${op.status}).`,
  };
}

// ---------------------------------------------------------------------------
// GET /api/outpasses/monitoring — Live Admin/Warden Monitoring Dashboard
// ---------------------------------------------------------------------------
router.get(
  '/monitoring',
  requireRoles('ADMIN', 'WARDEN'),
  asyncHandler(async (req, res) => {
    await runOverdueMonitor();

    const search = String(req.query.search || '').trim();
    const departmentId = String(req.query.departmentId || '').trim();
    const status = String(req.query.status || '').trim().toUpperCase();
    const gate = String(req.query.gate || '').trim();
    const method = String(req.query.method || '').trim().toUpperCase();
    const date = String(req.query.date || '').trim();
    const now = new Date();
    const soonCutoff = new Date(now.getTime() + 2 * 60 * 60_000);

    if (getDataMode() === 'demo-fallback') {
      const active = demoStore.outpasses.filter((o: any) => !o.deletedAt);
      return sendSuccess(res, {
        counts: {
          pending: active.filter((o) => o.status === 'PENDING').length,
          awaitingExit: active.filter((o) => o.status === 'APPROVED' && !o.exitedAt).length,
          outsideNow: active.filter((o) => o.status === 'EXITED' && !o.returnedAt).length,
          returningSoon: active.filter((o) => o.status === 'EXITED' && !o.returnedAt && new Date(o.expectedReturnAt) >= now && new Date(o.expectedReturnAt) <= soonCutoff).length,
          overdue: active.filter((o) => o.status === 'EXITED' && !o.returnedAt && new Date(o.expectedReturnAt) < now).length,
          completed: active.filter((o) => ['COMPLETED', 'RETURNED'].includes(o.status)).length,
          rejected: active.filter((o) => o.status === 'REJECTED').length,
          cancelled: active.filter((o) => o.status === 'CANCELLED').length,
          emergency: active.filter((o: any) => o.isEmergency).length,
          failedScans: demoStore.outpassVerifications.filter((v) => !['VALID', 'LATE_RETURN', 'MANUAL_VERIFIED'].includes(v.verificationStatus)).length,
        },
        overdueList: active.filter((o) => o.status === 'EXITED' && !o.returnedAt && new Date(o.expectedReturnAt) < now),
        recentExits: demoStore.outpassVerifications.filter((v) => v.verificationType === 'EXIT').slice(0, 10),
        recentReturns: demoStore.outpassVerifications.filter((v) => v.verificationType === 'RETURN').slice(0, 10),
        failedAttempts: demoStore.outpassVerifications.filter((v) => !['VALID', 'LATE_RETURN', 'MANUAL_VERIFIED'].includes(v.verificationStatus)).slice(0, 15),
        records: active.slice(0, 50),
      });
    }

    let dateFilter: { gte: Date; lte: Date } | undefined;
    if (date) {
      const s = new Date(`${date}T00:00:00.000Z`);
      const e = new Date(`${date}T23:59:59.999Z`);
      if (!Number.isNaN(s.getTime())) dateFilter = { gte: s, lte: e };
    }

    const baseWhere: any = {
      deletedAt: null,
      ...(departmentId ? { studentProfile: { departmentId } } : {}),
      ...(dateFilter ? { departureAt: dateFilter } : {}),
      ...(search
        ? {
            OR: [
              { outpassCode: { contains: search, mode: 'insensitive' } },
              { destination: { contains: search, mode: 'insensitive' } },
              { studentProfile: { studentId: { contains: search, mode: 'insensitive' } } },
              { studentProfile: { user: { fullName: { contains: search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
      ...(gate
        ? {
            OR: [
              { exitGate: { contains: gate, mode: 'insensitive' } },
              { returnGate: { contains: gate, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(method
        ? {
            OR: [
              { exitMethod: method as any },
              { returnMethod: method as any },
            ],
          }
        : {}),
    };

    const [
      allForCounts,
      filteredRecords,
      recentExits,
      recentReturns,
      failedAttempts,
    ] = await Promise.all([
      prisma.outpassRequest.findMany({
        where: { deletedAt: null },
        select: { status: true, exitedAt: true, returnedAt: true, expectedReturnAt: true, isEmergency: true, isOverdue: true },
      }),
      prisma.outpassRequest.findMany({
        where: {
          ...baseWhere,
          ...(status === 'OVERDUE'
            ? { status: 'EXITED', returnedAt: null, expectedReturnAt: { lt: now } }
            : status === 'COMPLETED'
            ? { status: { in: ['COMPLETED', 'RETURNED'] } }
            : status
            ? { status: status as any }
            : {}),
        },
        include: {
          studentProfile: {
            include: { user: { select: { fullName: true, email: true, phone: true } }, department: true },
          },
          approvals: { include: { approver: { select: { fullName: true, role: true } } }, orderBy: { decidedAt: 'desc' }, take: 1 },
          verifications: {
            where: { verificationStatus: { in: ['VALID', 'MANUAL_VERIFIED', 'LATE_RETURN'] } },
            select: { verificationType: true, gateLocation: true, verificationMethod: true, verifiedAt: true },
            orderBy: { verifiedAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.outpassVerification.findMany({
        where: { verificationType: 'EXIT', verificationStatus: { in: ['VALID', 'MANUAL_VERIFIED'] } },
        include: {
          outpassRequest: { select: { outpassCode: true, destination: true } },
          studentProfile: { include: { user: { select: { fullName: true } } } },
          verifiedBy: { select: { fullName: true } },
        },
        orderBy: { verifiedAt: 'desc' },
        take: 12,
      }),
      prisma.outpassVerification.findMany({
        where: { verificationType: 'RETURN', verificationStatus: { in: ['VALID', 'LATE_RETURN', 'MANUAL_VERIFIED'] } },
        include: {
          outpassRequest: { select: { outpassCode: true, destination: true } },
          studentProfile: { include: { user: { select: { fullName: true } } } },
          verifiedBy: { select: { fullName: true } },
        },
        orderBy: { verifiedAt: 'desc' },
        take: 12,
      }),
      prisma.outpassVerification.findMany({
        where: { verificationStatus: { notIn: ['VALID', 'LATE_RETURN', 'MANUAL_VERIFIED'] } },
        include: {
          outpassRequest: { select: { outpassCode: true } },
          studentProfile: { include: { user: { select: { fullName: true } } } },
          verifiedBy: { select: { fullName: true } },
        },
        orderBy: { verifiedAt: 'desc' },
        take: 20,
      }),
    ]);

    const overdueList = await prisma.outpassRequest.findMany({
      where: { deletedAt: null, status: 'EXITED', returnedAt: null, expectedReturnAt: { lt: now } },
      include: {
        studentProfile: {
          include: { user: { select: { fullName: true, phone: true, email: true } }, department: true },
        },
      },
      orderBy: { expectedReturnAt: 'asc' },
    });

    const policy = await getOutpassPolicy();
    return sendSuccess(res, {
      policy,
      counts: {
        pending: allForCounts.filter((o) => o.status === 'PENDING').length,
        awaitingExit: allForCounts.filter((o) => o.status === 'APPROVED' && !o.exitedAt && o.expectedReturnAt >= now).length,
        outsideNow: allForCounts.filter((o) => o.status === 'EXITED' && !o.returnedAt).length,
        returningSoon: allForCounts.filter((o) => o.status === 'EXITED' && !o.returnedAt && o.expectedReturnAt >= now && o.expectedReturnAt <= soonCutoff).length,
        overdue: overdueList.length,
        completed: allForCounts.filter((o) => o.status === 'COMPLETED' || o.status === 'RETURNED').length,
        rejected: allForCounts.filter((o) => o.status === 'REJECTED').length,
        cancelled: allForCounts.filter((o) => o.status === 'CANCELLED').length,
        emergency: allForCounts.filter((o) => o.isEmergency).length,
        failedScans: failedAttempts.length,
      },
      overdueList: overdueList.map((o) => ({
        ...o,
        lateMinutes: Math.max(1, Math.round((now.getTime() - o.expectedReturnAt.getTime()) / 60_000)),
        student: o.studentProfile,
      })),
      recentExits,
      recentReturns,
      failedAttempts,
      records: await Promise.all(
        filteredRecords.map((r) => {
          const lastExit = r.verifications?.find((v) => v.verificationType === 'EXIT');
          const lastReturn = r.verifications?.find((v) => v.verificationType === 'RETURN');
          return formatOutpassForClient(
            {
              ...r,
              exitGate: r.exitGate || lastExit?.gateLocation || (r.exitedAt ? 'Main Campus Gate' : null),
              exitMethod: r.exitMethod || lastExit?.verificationMethod || (r.exitedAt ? 'QR' : null),
              returnGate: r.returnGate || lastReturn?.gateLocation || (r.returnedAt ? 'Main Campus Gate' : null),
              returnMethod: r.returnMethod || lastReturn?.verificationMethod || (r.returnedAt ? 'QR' : null),
              student: r.studentProfile,
            },
            false
          );
        })
      ),
    });
  })
);

// GET /api/outpasses/manual-lookup — Secure guard/staff lookup for dead-phone / no-smartphone cases
router.get(
  '/manual-lookup',
  requireRoles('SECURITY_GUARD', 'WARDEN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 3) throw new AppError('Enter at least 3 characters (Outpass ID or Student ID).', 400);

    if (getDataMode() === 'demo-fallback') {
      const ql = q.toLowerCase();
      const matches = demoStore.outpasses
        .filter((o: any) => !o.deletedAt)
        .filter((o) => {
          const sp = demoStore.studentProfiles.find((s) => s.id === o.studentProfileId);
          return o.outpassCode.toLowerCase().includes(ql) || sp?.studentId?.toLowerCase().includes(ql);
        })
        .slice(0, 10);
      return sendSuccess(res, await Promise.all(matches.map((m) => formatOutpassForClient(m, false))));
    }

    const matches = await prisma.outpassRequest.findMany({
      where: {
        deletedAt: null,
        OR: [
          { outpassCode: { equals: q, mode: 'insensitive' } },
          { outpassCode: { contains: q, mode: 'insensitive' } },
          { studentProfile: { studentId: { equals: q, mode: 'insensitive' } } },
          { studentProfile: { studentId: { contains: q, mode: 'insensitive' } } },
        ],
      },
      include: {
        studentProfile: {
          include: {
            user: { select: { fullName: true, avatarUrl: true } }, // Minimum necessary student info
            department: { select: { code: true, name: true } },
          },
        },
        approvals: { include: { approver: { select: { fullName: true, role: true } } }, orderBy: { decidedAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const policy = await getOutpassPolicy();
    const now = new Date();
    const data = await Promise.all(
      matches.map(async (op) => {
        const evalResult = evaluateTwoStageScan(op, { outpassCode: op.outpassCode }, 'AUTO', now, policy.earlyGraceMinutes);
        return {
          ...(await formatOutpassForClient({ ...op, student: op.studentProfile }, false)),
          approver: op.approvals[0]
            ? { fullName: op.approvals[0].approver.fullName, role: op.approvals[0].approver.role, decidedAt: op.approvals[0].decidedAt }
            : null,
          evaluation: evalResult,
        };
      })
    );
    return sendSuccess(res, data);
  })
);

// GET /api/outpasses/policy — Active policy values + server-computed todayDate for UI hints
router.get(
  '/policy',
  asyncHandler(async (_req, res) => {
    const policy = await getOutpassPolicy();
    return sendSuccess(res, {
      ...policy,
      todayDate: getTodayInTimezone(policy.institutionTimezone),
      serverTime: new Date().toISOString(),
    });
  })
);

// GET /api/outpasses
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const requestedStudentId = String(req.query.studentProfileId || '').trim();
    const status = String(req.query.status || '').trim().toUpperCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const includeArchived = req.user?.role === 'ADMIN' && req.query.includeArchived === 'true';

    // Strict scoping: students only read their own outpasses
    const effectiveStudentId =
      req.user?.role === 'STUDENT' ? req.user.studentProfileId || '' : requestedStudentId;

    // Only the student owner should receive active QR images/tokens.
    // Wardens approve/reject; Security Guards verify at the gate; Admin oversees.
    const includeQr = req.user?.role === 'STUDENT';

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.outpasses
        .filter((o: any) => includeArchived || !o.deletedAt)
        .map((o) => {
          const sp = demoStore.studentProfiles.find((s) => s.id === o.studentProfileId);
          const approvals = demoStore.outpassApprovals
            .filter((a) => a.outpassRequestId === o.id)
            .map((a) => ({
              ...a,
              approverName: demoStore.users.find((u) => u.id === a.approverUserId)?.fullName || 'Warden',
            }));
          return {
            ...o,
            student: sp ? demoStore.hydrateStudent(sp) : null,
            approvals,
            verifications: demoStore.outpassVerifications.filter((v) => v.outpassRequestId === o.id),
          };
        });
      if (effectiveStudentId) items = items.filter((o) => o.studentProfileId === effectiveStudentId);
      if (status) {
        items = items.filter((o) =>
          status === 'COMPLETED' ? ['COMPLETED', 'RETURNED'].includes(o.status) : o.status === status
        );
      }
      if (search) {
        items = items.filter(
          (o) =>
            o.outpassCode.toLowerCase().includes(search) ||
            o.destination.toLowerCase().includes(search) ||
            o.student?.user?.fullName.toLowerCase().includes(search) ||
            o.student?.studentId.toLowerCase().includes(search)
        );
      }
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return sendSuccess(res, await Promise.all(items.map((i) => formatOutpassForClient(i, includeQr))));
    }

    const items = await prisma.outpassRequest.findMany({
      where: {
        ...(includeArchived ? {} : { deletedAt: null }),
        ...(effectiveStudentId ? { studentProfileId: effectiveStudentId } : {}),
        ...(status === 'OVERDUE'
          ? { status: 'EXITED', returnedAt: null, expectedReturnAt: { lt: new Date() } }
          : status === 'COMPLETED'
          ? { status: { in: ['COMPLETED', 'RETURNED'] } }
          : status
          ? { status: status as any }
          : {}),
        ...(search
          ? {
              OR: [
                { outpassCode: { contains: search, mode: 'insensitive' } },
                { destination: { contains: search, mode: 'insensitive' } },
                { studentProfile: { studentId: { contains: search, mode: 'insensitive' } } },
                { studentProfile: { user: { fullName: { contains: search, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
      include: {
        studentProfile: {
          include: { user: { select: { fullName: true, email: true, phone: true } }, department: true },
        },
        approvals: { include: { approver: { select: { fullName: true, role: true } } }, orderBy: { decidedAt: 'desc' } },
        verifications: { orderBy: { verifiedAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = await Promise.all(
      items.map((item) =>
        formatOutpassForClient(
          {
            ...item,
            student: item.studentProfile,
            approvals: item.approvals.map((a) => ({ ...a, approverName: a.approver.fullName })),
          },
          includeQr
        )
      )
    );
    return sendSuccess(res, formatted);
  })
);

// GET /api/outpasses/:id — Single outpass (for timeout recovery & ownership-scoped refresh)
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const includeQr = req.user?.role === 'STUDENT';
    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('Cannot access another student outpass.');
      }
      return sendSuccess(res, await formatOutpassForClient(op, includeQr));
    }
    const op = await prisma.outpassRequest.findUnique({
      where: { id },
      include: {
        studentProfile: { include: { user: { select: { fullName: true, email: true, phone: true } }, department: true } },
        approvals: { include: { approver: { select: { fullName: true, role: true } } }, orderBy: { decidedAt: 'desc' } },
        verifications: { orderBy: { verifiedAt: 'desc' } },
      },
    });
    if (!op) throw new NotFoundError('Outpass not found.');
    if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
      throw new ForbiddenError('Cannot access another student outpass.');
    }
    return sendSuccess(res, await formatOutpassForClient({ ...op, student: op.studentProfile }, includeQr));
  })
);

// GET /api/outpasses/:id/history — Full audit timeline (never returns raw QR tokens/hashes)
router.get(
  '/:id/history',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const op = getDataMode() === 'demo-fallback'
      ? demoStore.outpasses.find((o) => o.id === id)
      : await prisma.outpassRequest.findUnique({ where: { id } });
    if (!op) throw new NotFoundError('Outpass not found.');
    if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
      throw new ForbiddenError('You can only view history for your own outpass.');
    }

    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, {
        outpass: await formatOutpassForClient(op, false),
        approvals: demoStore.outpassApprovals.filter((a) => a.outpassRequestId === id),
        verifications: demoStore.outpassVerifications.filter((v) => v.outpassRequestId === id),
        tokens: [],
        statusHistory: [],
        auditLogs: [],
        exceptions: [],
        corrections: [],
      });
    }

    const [approvals, verifications, tokens, statusHistory, auditLogs, exceptions, corrections] = await Promise.all([
      prisma.outpassApproval.findMany({
        where: { outpassRequestId: id },
        include: { approver: { select: { fullName: true, role: true } } },
        orderBy: { decidedAt: 'desc' },
      }),
      prisma.outpassVerification.findMany({
        where: { outpassRequestId: id },
        include: { verifiedBy: { select: { fullName: true, role: true } } },
        orderBy: { verifiedAt: 'desc' },
      }),
      prisma.outpassQRToken.findMany({
        where: { outpassRequestId: id },
        select: { id: true, stage: true, issuedById: true, expiresAt: true, usedAt: true, revokedAt: true, revokeReason: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.outpassStatusHistory.findMany({
        where: { outpassRequestId: id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.outpassAuditLog.findMany({
        where: { outpassRequestId: id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.outpassException.findMany({
        where: { outpassRequestId: id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.outpassCorrection.findMany({
        where: { outpassRequestId: id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return sendSuccess(res, {
      outpass: await formatOutpassForClient(op, false),
      approvals,
      verifications,
      tokens,
      statusHistory,
      auditLogs,
      exceptions,
      corrections,
    });
  })
);

// POST /api/outpasses — Student submits request (idempotent + conflict detection + strict server-time validation)
router.post(
  '/',
  requireRoles('STUDENT', 'ADMIN'),
  validateBody(createOutpassSchema),
  asyncHandler(async (req, res) => {
    const studentProfileId =
      req.user?.role === 'STUDENT' ? req.user.studentProfileId : req.body.studentProfileId;
    if (!studentProfileId) {
      throw new AppError('Student profile not linked to this account.', 400);
    }

    const policy = await getOutpassPolicy();
    const { reason, destination, departureAt, expectedReturnAt, remarks, idempotencyKey } = req.body;
    const { depDate, retDate } = validateOutpassDates(departureAt, expectedReturnAt, policy.maxDurationHours, {
      requireSameDay: true,
      institutionTimezone: policy.institutionTimezone,
    });
    const outpassCode = generateCode('OP');

    if (getDataMode() === 'demo-fallback') {
      if (idempotencyKey) {
        const existingKey = demoStore.outpasses.find((o: any) => o.requestIdempotencyKey === idempotencyKey);
        if (existingKey) {
          return sendSuccess(res, await formatOutpassForClient(existingKey), {
            message: `Request already submitted (${existingKey.outpassCode}).`,
          });
        }
      }
      const sp = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      if (!sp) throw new NotFoundError('Student profile not found.');
      const existingActive = demoStore.outpasses.find(
        (o: any) =>
          !o.deletedAt &&
          o.studentProfileId === studentProfileId &&
          ['PENDING', 'APPROVED', 'EXITED'].includes(o.status)
      );
      if (existingActive) {
        throw new ConflictError(
          `You already have an active outpass (${existingActive.outpassCode} — ${existingActive.status}). You can submit a new request only after it is Rejected, Cancelled, or Completed.`
        );
      }
      const item: any = {
        id: demoStore.makeId('op'),
        outpassCode,
        studentProfileId,
        reason,
        destination,
        departureAt: depDate.toISOString(),
        expectedReturnAt: retDate.toISOString(),
        exitedAt: null,
        returnedAt: null,
        actualReturnAt: null,
        remarks: remarks || null,
        status: 'PENDING',
        requestIdempotencyKey: idempotencyKey || null,
        version: 1,
        createdAt: new Date().toISOString(),
      };
      demoStore.outpasses.unshift(item);
      await createNotificationsForRoles(['WARDEN'], {
        title: `New Outpass Request: ${outpassCode}`,
        message: `${req.user?.fullName || 'Student'} requested leave to ${destination}.`,
        category: 'OUTPASS',
        module: 'outpass',
        outpassRequestId: item.id,
        dedupeKey: `op-submit:${item.id}`,
      });
      return sendSuccess(res, await formatOutpassForClient({ ...item, student: demoStore.hydrateStudent(sp) }), {
        statusCode: 201,
        message: `Outpass request ${outpassCode} submitted for Warden approval.`,
      });
    }

    // Idempotency replay protection (prevents duplicate submissions on double click / retry)
    if (idempotencyKey) {
      const existingByKey = await prisma.outpassRequest.findUnique({
        where: { requestIdempotencyKey: idempotencyKey },
        include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
      });
      if (existingByKey) {
        if (req.user?.role === 'STUDENT' && existingByKey.studentProfileId !== studentProfileId) {
          throw new ConflictError('Idempotency key conflict.');
        }
        return sendSuccess(res, await formatOutpassForClient({ ...existingByKey, student: existingByKey.studentProfile }), {
          message: `Duplicate request safely ignored — returning existing outpass ${existingByKey.outpassCode}.`,
        });
      }
    }

    const item = await prisma.$transaction(async (tx) => {
      // Serialize concurrent outpass submissions per student (independent across different students)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${studentProfileId}))`;

      const sp = await tx.studentProfile.findUnique({
        where: { id: studentProfileId },
        include: { user: { select: { isActive: true, fullName: true } } },
      });
      if (!sp) throw new NotFoundError('Student profile not found.');
      if (!sp.user.isActive) throw new ForbiddenError('Disabled student accounts cannot submit outpass requests.');

      // Strictly allow at most ONE unresolved active outpass (PENDING, APPROVED, or EXITED) per student
      const activePass = await tx.outpassRequest.findFirst({
        where: {
          deletedAt: null,
          studentProfileId,
          status: { in: ['PENDING', 'APPROVED', 'EXITED'] },
        },
        select: { outpassCode: true, status: true },
        orderBy: { createdAt: 'desc' },
      });
      if (activePass) {
        throw new ConflictError(
          `You already have an active outpass (${activePass.outpassCode} — ${activePass.status}). You can submit a new request only after it is Rejected, Cancelled, or Completed.`
        );
      }

      const created = await tx.outpassRequest.create({
        data: {
          outpassCode,
          studentProfileId,
          reason,
          destination,
          departureAt: depDate,
          expectedReturnAt: retDate,
          remarks: remarks || null,
          status: 'PENDING',
          requestIdempotencyKey: idempotencyKey || null,
        },
        include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
      });

      await recordOutpassStatusHistory(tx, {
        outpassRequestId: created.id,
        previousStatus: null,
        newStatus: 'PENDING',
        changedById: req.user!.id,
        changedByRole: req.user!.role,
        reason: 'Outpass request submitted by student.',
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: created.id,
        action: 'OUTPASS_CREATED',
        previousState: null,
        newState: 'PENDING',
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason,
        metadata: { destination, departureAt: depDate.toISOString(), expectedReturnAt: retDate.toISOString() },
      });
      return created;
    });

    await createNotificationsForRoles(['WARDEN'], {
      title: `New Outpass Request: ${outpassCode}`,
      message: `${item.studentProfile.user.fullName} requested leave to ${destination}.`,
      category: 'OUTPASS',
      module: 'outpass',
      outpassRequestId: item.id,
      dedupeKey: `op-submit:${item.id}`,
    });

    return sendSuccess(
      res,
      await formatOutpassForClient({ ...item, student: item.studentProfile }),
      { statusCode: 201, message: `Outpass request ${outpassCode} submitted for Warden approval.` }
    );
  })
);

// PUT /api/outpasses/:id — Edit PENDING (or APPROVED before exit -> invalidates QR & requires reapproval!)
router.put(
  '/:id',
  requireRoles('STUDENT', 'ADMIN'),
  validateBody(editOutpassSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const policy = await getOutpassPolicy();
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const op: any = demoStore.outpasses.find((o) => o.id === id);
      if (!op || op.deletedAt) throw new NotFoundError('Outpass not found.');
      if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You can only edit your own outpass.');
      }
      if (!['PENDING', 'APPROVED'].includes(op.status)) {
        throw new AppError(`Cannot modify an outpass in status ${op.status}.`, 400);
      }
      const nextDep = req.body.departureAt || op.departureAt;
      const nextRet = req.body.expectedReturnAt || op.expectedReturnAt;
      validateOutpassDates(nextDep, nextRet, policy.maxDurationHours, {
        requireSameDay: true,
        institutionTimezone: policy.institutionTimezone,
      });
      const wasApproved = op.status === 'APPROVED';
      Object.assign(op, req.body);
      if (wasApproved) {
        op.status = 'PENDING';
        op.reapprovalRequired = true;
        op.exitTokenEnc = null;
        op.exitTokenHash = null;
      }
      return sendSuccess(res, await formatOutpassForClient(op), {
        message: wasApproved
          ? 'Approved details changed — old QR invalidated and sent back for Warden reapproval.'
          : 'Outpass request updated.',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op || op.deletedAt) throw new NotFoundError('Outpass not found.');
      if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You cannot modify another student’s outpass request.');
      }
      if (!['PENDING', 'APPROVED'].includes(op.status)) {
        throw new AppError(`Cannot edit an outpass with status ${op.status}.`, 400);
      }
      if (op.exitedAt || op.exitVerifiedAt) {
        throw new AppError('Cannot edit an outpass after campus exit has been recorded.', 400);
      }

      const nextDepStr = req.body.departureAt || op.departureAt.toISOString();
      const nextRetStr = req.body.expectedReturnAt || op.expectedReturnAt.toISOString();
      const { depDate, retDate } = validateOutpassDates(nextDepStr, nextRetStr, policy.maxDurationHours, {
        requireSameDay: true,
        institutionTimezone: policy.institutionTimezone,
      });

      const importantChanged =
        (req.body.destination && req.body.destination !== op.destination) ||
        (req.body.departureAt && depDate.getTime() !== op.departureAt.getTime()) ||
        (req.body.expectedReturnAt && retDate.getTime() !== op.expectedReturnAt.getTime()) ||
        (req.body.reason && req.body.reason !== op.reason);

      const requireReapproval = op.status === 'APPROVED' && Boolean(importantChanged);

      const updated = await tx.outpassRequest.update({
        where: { id },
        data: {
          reason: req.body.reason ?? op.reason,
          destination: req.body.destination ?? op.destination,
          departureAt: depDate,
          expectedReturnAt: retDate,
          remarks: req.body.remarks ?? op.remarks,
          version: { increment: 1 },
          ...(requireReapproval
            ? {
                status: 'PENDING',
                reapprovalRequired: true,
                exitTokenHash: null,
                exitTokenEnc: null,
                exitTokenUsedAt: null,
              }
            : {}),
        },
        include: { studentProfile: { include: { user: { select: { fullName: true } }, department: true } } },
      });

      if (requireReapproval) {
        await tx.outpassQRToken.updateMany({
          where: { outpassRequestId: id, usedAt: null, revokedAt: null },
          data: { revokedAt: now, revokeReason: 'Invalidated due to outpass modification requiring reapproval.' },
        });
        await recordOutpassStatusHistory(tx, {
          outpassRequestId: id,
          previousStatus: 'APPROVED',
          newStatus: 'PENDING',
          changedById: req.user!.id,
          changedByRole: req.user!.role,
          reason: 'Modified approved outpass details — reapproval required, previous QR invalidated.',
        });
      }

      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: requireReapproval ? 'OUTPASS_MODIFIED_REAPPROVAL_REQUIRED' : 'OUTPASS_MODIFIED',
        previousState: op.status,
        newState: updated.status,
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason: requireReapproval ? 'Important approved fields updated' : 'Pending request updated',
        metadata: { previousDestination: op.destination, newDestination: updated.destination },
      });

      return { updated, requireReapproval };
    });

    if (result.requireReapproval) {
      await createNotificationsForRoles(['WARDEN'], {
        title: `Reapproval Needed: ${result.updated.outpassCode}`,
        message: 'Approved outpass details were modified. Old QR invalidated; awaiting reapproval.',
        category: 'OUTPASS',
        module: 'outpass',
        outpassRequestId: result.updated.id,
        dedupeKey: `op-reapp:${result.updated.id}:${result.updated.version}`,
      });
    }

    return sendSuccess(res, await formatOutpassForClient({ ...result.updated, student: result.updated.studentProfile }), {
      message: result.requireReapproval
        ? 'Details updated — previous QR invalidated and sent back for Warden reapproval.'
        : 'Outpass request updated.',
    });
  })
);

// POST /api/outpasses/emergency-approve — Separate controlled emergency approval workflow
router.post(
  '/emergency-approve',
  requireRoles('WARDEN', 'ADMIN'),
  validateBody(emergencyApproveSchema),
  asyncHandler(async (req, res) => {
    const policy = await getOutpassPolicy();
    const { studentProfileId, reason, destination, departureAt, expectedReturnAt, emergencyReason, exceptionType, remarks } = req.body;
    const now = new Date();
    const depDate = departureAt ? new Date(departureAt) : now;
    const retDate = new Date(expectedReturnAt);
    if (Number.isNaN(depDate.getTime()) || Number.isNaN(retDate.getTime()) || retDate.getTime() <= depDate.getTime()) {
      throw new AppError('Invalid emergency outpass departure/return times.', 400);
    }
    if ((retDate.getTime() - depDate.getTime()) / (60 * 60_000) > policy.maxDurationHours) {
      throw new AppError(`Emergency outpass exceeds max duration of ${policy.maxDurationHours} hours.`, 400);
    }

    const outpassCode = generateCode('EOP');
    const rawExitToken = generateRawToken('out');
    const exitTokenHash = hashToken(rawExitToken);
    const exitTokenEnc = encryptQrToken(rawExitToken);

    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      if (!sp) throw new NotFoundError('Student not found.');
      const op: any = {
        id: demoStore.makeId('op'),
        outpassCode,
        studentProfileId,
        reason,
        destination,
        departureAt: depDate.toISOString(),
        expectedReturnAt: retDate.toISOString(),
        remarks: remarks || `EMERGENCY: ${emergencyReason}`,
        status: 'APPROVED',
        isEmergency: true,
        emergencyReason,
        exitTokenHash,
        exitTokenEnc,
        createdAt: now.toISOString(),
      };
      demoStore.outpasses.unshift(op);
      return sendSuccess(res, await formatOutpassForClient(op, false), {
        statusCode: 201,
        message: `Emergency outpass ${outpassCode} approved and OUT-SCAN QR issued to student.`,
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      const sp = await tx.studentProfile.findUnique({ where: { id: studentProfileId }, include: { user: true } });
      if (!sp) throw new NotFoundError('Student not found.');
      if (!sp.user.isActive) throw new ForbiddenError('Cannot approve emergency outpass for a disabled account.');

      const op = await tx.outpassRequest.create({
        data: {
          outpassCode,
          studentProfileId,
          reason,
          destination,
          departureAt: depDate,
          expectedReturnAt: retDate,
          remarks: remarks || `EMERGENCY: ${emergencyReason}`,
          status: 'APPROVED',
          isEmergency: true,
          emergencyReason,
          alternateApproverId: req.user!.role === 'ADMIN' ? req.user!.id : null,
          exitTokenHash,
          exitTokenEnc,
        },
        include: { studentProfile: { include: { user: { select: { id: true, fullName: true, email: true } }, department: true } } },
      });

      await tx.outpassApproval.create({
        data: {
          outpassRequestId: op.id,
          approverUserId: req.user!.id,
          decision: 'APPROVED',
          isEmergency: true,
          isAlternate: req.user!.role === 'ADMIN',
          remarks: `EMERGENCY (${exceptionType}): ${emergencyReason}`,
        },
      });
      await tx.outpassQRToken.create({
        data: {
          outpassRequestId: op.id,
          stage: 'OUT_SCAN',
          tokenHash: exitTokenHash,
          tokenEnc: exitTokenEnc,
          issuedById: req.user!.id,
          expiresAt: retDate,
        },
      });
      await tx.outpassException.create({
        data: {
          outpassRequestId: op.id,
          exceptionType,
          reason: emergencyReason,
          notes: remarks || null,
          reportedById: req.user!.id,
          reportedByRole: req.user!.role,
        },
      });
      await recordOutpassStatusHistory(tx, {
        outpassRequestId: op.id,
        previousStatus: null,
        newStatus: 'APPROVED',
        changedById: req.user!.id,
        changedByRole: req.user!.role,
        reason: `Emergency approval (${exceptionType}): ${emergencyReason}`,
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: op.id,
        action: 'EMERGENCY_APPROVAL',
        previousState: null,
        newState: 'APPROVED',
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason: emergencyReason,
        metadata: { exceptionType, destination },
      });
      return op;
    });

    await createNotificationsForUsers([created.studentProfile.userId], {
      title: `Emergency Outpass Approved: ${outpassCode}`,
      message: `Approved for ${destination}. Your OUT-SCAN QR is active immediately.`,
      category: 'OUTPASS_EMERGENCY',
      linkPath: '/student/outpass',
      outpassRequestId: created.id,
      dedupeKey: `op-emg-stu:${created.id}`,
    });
    await createNotificationsForRoles(['ADMIN', 'WARDEN'], {
      title: `Emergency Outpass Issued: ${outpassCode}`,
      message: `Approved by ${req.user!.fullName} (${exceptionType}) — ${emergencyReason}`,
      category: 'OUTPASS_EMERGENCY',
      module: 'outpass',
      outpassRequestId: created.id,
      dedupeKey: `op-emg-staff:${created.id}`,
    }, req.user!.id);

    return sendSuccess(res, await formatOutpassForClient({ ...created, student: created.studentProfile }, false), {
      statusCode: 201,
      message: `Emergency outpass ${outpassCode} approved and OUT-SCAN QR issued to student.`,
    });
  })
);

// POST /api/outpasses/:id/approve — Atomic concurrency-safe Warden approval + OUT-SCAN QR generation
router.post(
  '/:id/approve',
  requireRoles('WARDEN', 'ADMIN'),
  validateBody(decisionSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { remarks, isAlternate } = req.body;
    const approverUserId = req.user!.id;
    const policy = await getOutpassPolicy();
    const now = new Date();

    if (isAlternate && !policy.allowAlternateWarden) {
      throw new ForbiddenError('Alternate Warden approval is currently disabled by campus policy.');
    }

    const rawExitToken = generateRawToken('out');
    const exitTokenHash = hashToken(rawExitToken);
    const exitTokenEnc = encryptQrToken(rawExitToken);

    if (getDataMode() === 'demo-fallback') {
      const op: any = demoStore.outpasses.find((o) => o.id === id);
      if (!op || op.deletedAt) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new ConflictError(`Cannot approve an outpass with status ${op.status}.`);
      }
      if (!policy.allowLateApproval && new Date(op.expectedReturnAt).getTime() < now.getTime()) {
        throw new AppError('Late approval rejected: expected return time has already passed.', 400);
      }
      op.status = 'APPROVED';
      op.exitTokenHash = exitTokenHash;
      op.exitTokenEnc = exitTokenEnc;
      op.exitTokenUsedAt = null;
      op.returnTokenHash = null;
      op.returnTokenEnc = null;
      op.returnTokenUsedAt = null;
      op.reapprovalRequired = false;
      if (remarks) op.remarks = remarks;
      demoStore.outpassApprovals.push({
        id: demoStore.makeId('opa'),
        outpassRequestId: op.id,
        approverUserId,
        decision: 'APPROVED',
        remarks: remarks || 'Approved by Warden.',
        decidedAt: now.toISOString(),
      });
      return sendSuccess(res, await formatOutpassForClient(op, false), {
        message: `Outpass ${op.outpassCode} approved. OUT-SCAN QR is now available to the student.`,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op || op.deletedAt) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new ConflictError(`Cannot approve: outpass is already ${op.status}.`);
      }
      if (!policy.allowLateApproval && op.expectedReturnAt.getTime() < now.getTime()) {
        throw new AppError('Late approval rejected: the expected return time has already passed.', 400);
      }

      // Atomic transition protects against simultaneous conflicting decisions by multiple Wardens
      const locked = await tx.outpassRequest.updateMany({
        where: { id, status: 'PENDING', deletedAt: null },
        data: {
          status: 'APPROVED',
          exitTokenHash,
          exitTokenEnc,
          exitTokenUsedAt: null,
          returnTokenHash: null,
          returnTokenEnc: null,
          returnTokenUsedAt: null,
          reapprovalRequired: false,
          revokedAt: null,
          revokeReason: null,
          alternateApproverId: isAlternate ? approverUserId : null,
          version: { increment: 1 },
          ...(remarks ? { remarks } : {}),
        },
      });
      if (locked.count === 0) {
        throw new ConflictError('Approval conflict: another Warden just processed this request.');
      }

      await tx.outpassApproval.create({
        data: {
          outpassRequestId: id,
          approverUserId,
          decision: 'APPROVED',
          isAlternate: Boolean(isAlternate),
          remarks: remarks || (isAlternate ? 'Approved by alternate authority.' : 'Approved by Warden.'),
        },
      });
      await tx.outpassQRToken.create({
        data: {
          outpassRequestId: id,
          stage: 'OUT_SCAN',
          tokenHash: exitTokenHash,
          tokenEnc: exitTokenEnc,
          issuedById: approverUserId,
          expiresAt: op.expectedReturnAt,
        },
      });
      await recordOutpassStatusHistory(tx, {
        outpassRequestId: id,
        previousStatus: 'PENDING',
        newStatus: 'APPROVED',
        changedById: approverUserId,
        changedByRole: req.user!.role,
        reason: remarks || 'Approved by Warden.',
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: isAlternate ? 'OUTPASS_APPROVED_ALTERNATE' : 'OUTPASS_APPROVED',
        previousState: 'PENDING',
        newState: 'APPROVED',
        actorUserId: approverUserId,
        actorRole: req.user!.role,
        reason: remarks || 'Approved by Warden.',
      });
      return tx.outpassRequest.findUniqueOrThrow({ where: { id } });
    });

    const studentUser = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (studentUser) {
      await createNotificationsForUsers([studentUser.userId], {
        title: `Outpass Approved: ${updated.outpassCode}`,
        message: 'Your outpass was approved! Your OUT-SCAN QR code is now ready under My Outpasses.',
        category: 'OUTPASS',
        linkPath: '/student/outpass',
        outpassRequestId: updated.id,
        dedupeKey: `op-approved:${updated.id}:v${updated.version}`,
      });
    }
    return sendSuccess(res, await formatOutpassForClient(updated, false), {
      message: `Outpass ${updated.outpassCode} approved. OUT-SCAN QR is now available to the student.`,
    });
  })
);

// POST /api/outpasses/:id/rotate-qr — Invalidate old QR immediately & generate a fresh token
router.post(
  '/:id/rotate-qr',
  requireRoles('WARDEN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const reason = String(req.body?.reason || 'Manual QR rotation by staff').trim();
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      throw new AppError('QR rotation requires PostgreSQL mode.', 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op || op.deletedAt) throw new NotFoundError('Outpass not found.');
      if (op.status !== 'APPROVED' && op.status !== 'EXITED') {
        throw new AppError(`Cannot rotate QR for outpass in status ${op.status}.`, 400);
      }
      if (op.status === 'APPROVED' && !op.exitedAt && op.expectedReturnAt.getTime() < now.getTime()) {
        throw new AppError('Cannot rotate QR for an expired outpass. Request a new or emergency outpass instead.', 400);
      }

      const stage = op.status === 'APPROVED' ? 'OUT_SCAN' : 'IN_SCAN';
      const rawNew = generateRawToken(stage === 'OUT_SCAN' ? 'out' : 'in');
      const newHash = hashToken(rawNew);
      const newEnc = encryptQrToken(rawNew);

      await tx.outpassQRToken.updateMany({
        where: { outpassRequestId: id, stage, usedAt: null, revokedAt: null },
        data: { revokedAt: now, revokeReason: reason },
      });

      await tx.outpassQRToken.create({
        data: {
          outpassRequestId: id,
          stage,
          tokenHash: newHash,
          tokenEnc: newEnc,
          issuedById: req.user!.id,
          expiresAt: stage === 'OUT_SCAN' ? op.expectedReturnAt : null,
        },
      });

      const resOp = await tx.outpassRequest.update({
        where: { id },
        data: stage === 'OUT_SCAN'
          ? { exitTokenHash: newHash, exitTokenEnc: newEnc, version: { increment: 1 } }
          : { returnTokenHash: newHash, returnTokenEnc: newEnc, version: { increment: 1 } },
      });

      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: 'QR_TOKEN_ROTATED',
        previousState: stage,
        newState: stage,
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason,
      });
      return resOp;
    });

    return sendSuccess(res, await formatOutpassForClient(updated, false), {
      message: 'Previous QR invalidated immediately and fresh QR issued to student.',
    });
  })
);

// POST /api/outpasses/:id/reject — Warden/Admin rejects with mandatory reason (atomic)
router.post(
  '/:id/reject',
  requireRoles('WARDEN', 'ADMIN'),
  validateBody(rejectSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;
    const approverUserId = req.user!.id;

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new ConflictError(`Cannot reject an outpass with status ${op.status}.`);
      }
      op.status = 'REJECTED';
      op.remarks = reason;
      demoStore.outpassApprovals.push({
        id: demoStore.makeId('opa'),
        outpassRequestId: op.id,
        approverUserId,
        decision: 'REJECTED',
        remarks: reason,
        decidedAt: new Date().toISOString(),
      });
      return sendSuccess(res, await formatOutpassForClient(op, false), {
        message: `Outpass ${op.outpassCode} rejected.`,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op || op.deletedAt) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new ConflictError(`Cannot reject: outpass is already ${op.status}.`);
      }
      const locked = await tx.outpassRequest.updateMany({
        where: { id, status: 'PENDING', deletedAt: null },
        data: { status: 'REJECTED', remarks: reason, version: { increment: 1 } },
      });
      if (locked.count === 0) {
        throw new ConflictError('Decision conflict: another Warden just processed this request.');
      }
      await tx.outpassApproval.create({
        data: { outpassRequestId: id, approverUserId, decision: 'REJECTED', remarks: reason },
      });
      await recordOutpassStatusHistory(tx, {
        outpassRequestId: id,
        previousStatus: 'PENDING',
        newStatus: 'REJECTED',
        changedById: approverUserId,
        changedByRole: req.user!.role,
        reason,
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: 'OUTPASS_REJECTED',
        previousState: 'PENDING',
        newState: 'REJECTED',
        actorUserId: approverUserId,
        actorRole: req.user!.role,
        reason,
      });
      return tx.outpassRequest.findUniqueOrThrow({ where: { id } });
    });

    const rejStudent = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (rejStudent) {
      await createNotificationsForUsers([rejStudent.userId], {
        title: `Outpass Rejected: ${updated.outpassCode}`,
        message: `Reason: ${reason}`,
        category: 'OUTPASS',
        linkPath: '/student/outpass',
        outpassRequestId: updated.id,
        dedupeKey: `op-rejected:${updated.id}`,
      });
    }
    return sendSuccess(res, await formatOutpassForClient(updated, false), {
      message: `Outpass ${updated.outpassCode} rejected.`,
    });
  })
);

// POST /api/outpasses/:id/revoke — Warden/Admin revokes approval (invalidates QR; never erases exit)
router.post(
  '/:id/revoke',
  requireRoles('WARDEN', 'ADMIN'),
  validateBody(z.object({ reason: z.string().trim().min(5, 'Mandatory revocation reason required.').max(400) })),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const op: any = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      const alreadyExited = Boolean(op.exitedAt || op.status === 'EXITED');
      if (!alreadyExited) op.status = 'CANCELLED';
      op.revokedAt = now.toISOString();
      op.revokeReason = reason;
      op.exitTokenEnc = null;
      return sendSuccess(res, await formatOutpassForClient(op, false), {
        message: alreadyExited ? 'Revocation logged — exit record preserved.' : `Outpass ${op.outpassCode} revoked and QR invalidated.`,
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id }, include: { studentProfile: { select: { userId: true } } } });
      if (!op || op.deletedAt) throw new NotFoundError('Outpass not found.');
      if (['COMPLETED', 'RETURNED', 'REJECTED'].includes(op.status)) {
        throw new AppError(`Cannot revoke an outpass in status ${op.status}.`, 400);
      }
      const alreadyExited = Boolean(op.exitedAt || op.exitVerifiedAt || op.status === 'EXITED');
      if (
        !alreadyExited &&
        op.status === 'APPROVED' &&
        op.expectedReturnAt.getTime() < now.getTime() &&
        req.user?.role !== 'ADMIN'
      ) {
        throw new AppError('Expired approved outpasses cannot be revoked by Warden. Use Admin intervention if required.', 400);
      }

      const updated = await tx.outpassRequest.update({
        where: { id },
        data: {
          status: alreadyExited ? op.status : 'CANCELLED',
          revokedAt: now,
          revokedById: req.user!.id,
          revokeReason: reason,
          exitTokenEnc: null,
          exitTokenHash: alreadyExited ? op.exitTokenHash : null,
          returnTokenEnc: alreadyExited ? op.returnTokenEnc : null,
          remarks: `Revoked by ${req.user!.role}: ${reason}`,
          version: { increment: 1 },
        },
      });
      await tx.outpassQRToken.updateMany({
        where: { outpassRequestId: id, usedAt: null, revokedAt: null, ...(alreadyExited ? { stage: 'OUT_SCAN' } : {}) },
        data: { revokedAt: now, revokeReason: reason },
      });
      await recordOutpassStatusHistory(tx, {
        outpassRequestId: id,
        previousStatus: op.status,
        newStatus: updated.status,
        changedById: req.user!.id,
        changedByRole: req.user!.role,
        reason: `Approval revoked: ${reason}`,
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: alreadyExited ? 'OUTPASS_REVOKED_AFTER_EXIT' : 'OUTPASS_REVOKED',
        previousState: op.status,
        newState: updated.status,
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason,
      });
      return { updated, alreadyExited, studentUserId: op.studentProfile.userId };
    });

    await createNotificationsForUsers([result.studentUserId], {
      title: `Outpass Revoked: ${result.updated.outpassCode}`,
      message: `Reason: ${reason}`,
      category: 'OUTPASS',
      linkPath: '/student/outpass',
      outpassRequestId: id,
      dedupeKey: `op-revoked:${id}:v${result.updated.version}`,
    });

    return sendSuccess(res, await formatOutpassForClient(result.updated, false), {
      message: result.alreadyExited
        ? `Revocation logged for ${result.updated.outpassCode}. Recorded exit history has been preserved.`
        : `Outpass ${result.updated.outpassCode} revoked and active QR invalidated immediately.`,
    });
  })
);

// POST /api/outpasses/:id/cancel — State-dependent safe cancellation (invalidates QR if approved before exit)
router.post(
  '/:id/cancel',
  requireRoles('STUDENT', 'ADMIN'),
  validateBody(cancelOrRevokeSchema.optional()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const reason = req.body?.reason || (req.user?.role === 'STUDENT' ? 'Cancelled by student.' : 'Cancelled by Admin.');
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass request not found.');
      if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You can only cancel your own outpass request.');
      }
      if (!['PENDING', 'APPROVED'].includes(op.status) || op.exitedAt) {
        throw new AppError('Cannot cancel an outpass after campus exit or completion.', 400);
      }
      op.status = 'CANCELLED';
      op.exitTokenEnc = null;
      op.exitTokenHash = null;
      return sendSuccess(res, await formatOutpassForClient(op, false), { message: 'Outpass cancelled.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op || op.deletedAt) throw new NotFoundError('Outpass request not found.');
      if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You can only cancel your own outpass request.');
      }
      if (op.exitedAt || op.exitVerifiedAt || op.status === 'EXITED') {
        throw new AppError('Cannot cancel after campus exit has been recorded. Exit history must be preserved.', 400);
      }
      if (!['PENDING', 'APPROVED'].includes(op.status)) {
        throw new AppError(`Cannot cancel an outpass in status ${op.status}.`, 400);
      }

      const resOp = await tx.outpassRequest.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          exitTokenHash: null,
          exitTokenEnc: null,
          revokedAt: op.status === 'APPROVED' ? now : null,
          revokeReason: op.status === 'APPROVED' ? reason : null,
          remarks: reason,
          version: { increment: 1 },
        },
      });
      if (op.status === 'APPROVED') {
        await tx.outpassQRToken.updateMany({
          where: { outpassRequestId: id, usedAt: null, revokedAt: null },
          data: { revokedAt: now, revokeReason: reason },
        });
      }
      await recordOutpassStatusHistory(tx, {
        outpassRequestId: id,
        previousStatus: op.status,
        newStatus: 'CANCELLED',
        changedById: req.user!.id,
        changedByRole: req.user!.role,
        reason,
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: op.status === 'APPROVED' ? 'OUTPASS_CANCELLED_AFTER_APPROVAL' : 'OUTPASS_CANCELLED',
        previousState: op.status,
        newState: 'CANCELLED',
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason,
      });
      return resOp;
    });

    const cancelledStudent = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (cancelledStudent) {
      await createNotificationsForUsers([cancelledStudent.userId], {
        title: `Outpass Cancelled: ${updated.outpassCode}`,
        message: 'Your outpass request has been cancelled and any active QR invalidated.',
        category: 'OUTPASS',
        linkPath: '/student/outpass',
        outpassRequestId: updated.id,
        dedupeKey: `op-cancelled:${updated.id}`,
      });
    }
    return sendSuccess(res, await formatOutpassForClient(updated, false), {
      message: 'Outpass cancelled and any active QR invalidated immediately.',
    });
  })
);

// POST /api/outpasses/verify — Legacy Warden quick lookup
router.post(
  '/verify',
  requireRoles('WARDEN', 'ADMIN', 'SECURITY_GUARD'),
  asyncHandler(async (req, res) => {
    const codeOrToken = String(req.body.codeOrToken || req.body.qrData || '').trim();
    if (!codeOrToken) throw new AppError('Enter an Outpass ID or QR token.', 400);
    const scanned = parseScannedQr(codeOrToken);
    const tokenHash = scanned.token ? hashToken(scanned.token) : null;

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find(
        (o) =>
          (tokenHash && (o.exitTokenHash === tokenHash || o.returnTokenHash === tokenHash)) ||
          (scanned.outpassCode && o.outpassCode.toLowerCase() === scanned.outpassCode.toLowerCase())
      );
      if (!op) throw new NotFoundError('No outpass found matching that ID or QR token.');
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      const valid = op.status === 'APPROVED' || op.status === 'EXITED';
      return sendSuccess(res, {
        valid,
        message: valid ? `Active approved outpass (${op.status}).` : `Outpass is not active (status: ${op.status}).`,
        outpass: await formatOutpassForClient({ ...op, student: sp ? demoStore.hydrateStudent(sp) : null }, false),
      });
    }

    const op = await prisma.outpassRequest.findFirst({
      where: {
        OR: [
          ...(tokenHash ? [{ exitTokenHash: tokenHash }, { returnTokenHash: tokenHash }] : []),
          ...(scanned.outpassCode ? [{ outpassCode: { equals: scanned.outpassCode, mode: 'insensitive' as const } }] : []),
        ],
      },
      include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
    });
    if (!op) throw new NotFoundError('No outpass found matching that ID or QR token.');
    const valid = !op.deletedAt && (op.status === 'APPROVED' || op.status === 'EXITED');
    return sendSuccess(res, {
      valid,
      message: valid ? `Active approved outpass (${op.status}).` : `Outpass is not active (status: ${op.deletedAt ? 'ARCHIVED' : op.status}).`,
      outpass: await formatOutpassForClient({ ...op, student: op.studentProfile }, false),
    });
  })
);

// POST /api/outpasses/verify-qr — Security Guard two-stage QR validation (read-only + rate-limited + logs failures)
router.post(
  '/verify-qr',
  requireRoles('SECURITY_GUARD', 'ADMIN'),
  validateBody(verifyQrSchema),
  asyncHandler(async (req, res) => {
    const policy = await getOutpassPolicy();
    const actorKey = req.user!.id;
    const rateCheck = checkInvalidScanRateLimit(actorKey, policy);
    if (!rateCheck.allowed) {
      throw new AppError(
        `Too many invalid scan attempts. Please wait ${rateCheck.retryAfterSec}s before scanning again.`,
        429
      );
    }

    const { qrData, expectedType, gateLocation, logAttempt } = req.body;
    const scanned = parseScannedQr(qrData);
    const tokenHash = scanned.token ? hashToken(scanned.token) : null;
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find(
        (o) =>
          (tokenHash && (o.exitTokenHash === tokenHash || o.returnTokenHash === tokenHash)) ||
          (scanned.outpassCode && o.outpassCode.toLowerCase() === scanned.outpassCode.toLowerCase())
      );
      if (!op) {
        recordInvalidScanAttempt(actorKey);
        return sendSuccess(res, {
          valid: false,
          verificationStatus: 'INVALID',
          recommendedAction: 'NONE',
          stage: 'NONE',
          message: 'Invalid QR code — no matching digital outpass found.',
          outpass: null,
        });
      }
      const evaluation = evaluateTwoStageScan(op, scanned, expectedType, now, policy.earlyGraceMinutes);
      if (!evaluation.valid) recordInvalidScanAttempt(actorKey);
      else clearInvalidScanAttempts(actorKey);
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      const approval = demoStore.outpassApprovals.find((a) => a.outpassRequestId === op.id);
      const approver = approval ? demoStore.users.find((u) => u.id === approval.approverUserId) : null;
      return sendSuccess(res, {
        ...evaluation,
        identityCheckRequired: evaluation.valid,
        outpass: {
          ...(await formatOutpassForClient(op, false)),
          student: sp ? demoStore.hydrateStudent(sp) : null,
          approver: approver
            ? { fullName: approver.fullName, role: approver.role, decidedAt: approval?.decidedAt, remarks: approval?.remarks }
            : null,
        },
      });
    }

    // When a cryptographic token is present, match strictly by ACTIVE token hash FIRST
    // so rotated/revoked tokens are accurately flagged as REVOKED (not masked by outpassCode).
    const opInclude = {
      studentProfile: {
        include: {
          user: { select: { fullName: true, email: true, avatarUrl: true } },
          department: true,
        },
      },
      approvals: {
        include: { approver: { select: { fullName: true, role: true } } },
        orderBy: { decidedAt: 'desc' as const },
        take: 1,
      },
    };
    const op = tokenHash
      ? await prisma.outpassRequest.findFirst({
          where: { OR: [{ exitTokenHash: tokenHash }, { returnTokenHash: tokenHash }] },
          include: opInclude,
        })
      : scanned.outpassCode
      ? await prisma.outpassRequest.findFirst({
          where: { outpassCode: { equals: scanned.outpassCode, mode: 'insensitive' as const } },
          include: opInclude,
        })
      : null;

    // Check if the token belongs to a revoked/rotated QR history record
    if (!op && tokenHash) {
      const histTok = await prisma.outpassQRToken.findUnique({ where: { tokenHash } });
      if (histTok) {
        recordInvalidScanAttempt(actorKey);
        if (logAttempt) {
          await prisma.outpassVerification.create({
            data: {
              outpassRequestId: histTok.outpassRequestId,
              verifiedByUserId: actorKey,
              verificationType: histTok.stage === 'IN_SCAN' ? 'RETURN' : 'EXIT',
              verificationStatus: histTok.revokedAt ? 'REVOKED' : 'INVALID',
              verificationMethod: 'QR',
              gateLocation: gateLocation || null,
              identityChecked: false,
              notes: histTok.revokedAt
                ? `Scanned revoked QR token (${histTok.revokeReason || 'rotated/cancelled'}).`
                : 'Scanned superseded QR token.',
            },
          });
        }
        return sendSuccess(res, {
          valid: false,
          verificationStatus: histTok.revokedAt ? 'REVOKED' : 'INVALID',
          recommendedAction: 'NONE',
          stage: histTok.stage,
          message: histTok.revokedAt
            ? `QR code revoked (${histTok.revokeReason || 'invalidated'}). Ask student for the updated active QR.`
            : 'QR code has been replaced or is no longer active.',
          outpass: null,
        });
      }
    }

    if (!op) {
      recordInvalidScanAttempt(actorKey);
      console.warn(`[Campus360] Failed outpass scan by ${actorKey} token=${redactQrForLog(scanned.token || scanned.outpassCode)}`);
      return sendSuccess(res, {
        valid: false,
        verificationStatus: 'INVALID',
        recommendedAction: 'NONE',
        stage: 'NONE',
        message: 'Invalid QR code — no matching digital outpass found.',
        outpass: null,
      });
    }

    const evaluation = evaluateTwoStageScan(op, scanned, expectedType, now, policy.earlyGraceMinutes);
    if (!evaluation.valid) {
      recordInvalidScanAttempt(actorKey);
      if (logAttempt) {
        await prisma.outpassVerification.create({
          data: {
            outpassRequestId: op.id,
            studentProfileId: op.studentProfileId,
            securityGuardProfileId: req.user!.securityGuardProfileId || null,
            verifiedByUserId: actorKey,
            verificationType: evaluation.stage === 'IN_SCAN' || expectedType === 'RETURN' ? 'RETURN' : 'EXIT',
            verificationStatus: evaluation.verificationStatus,
            verificationMethod: 'QR',
            gateLocation: gateLocation || null,
            identityChecked: false,
            notes: evaluation.message,
          },
        });
      }
    } else {
      clearInvalidScanAttempts(actorKey);
    }

    const approval = op.approvals[0];
    return sendSuccess(res, {
      ...evaluation,
      identityCheckRequired: evaluation.valid,
      outpass: {
        ...(await formatOutpassForClient(op, false)),
        student: op.studentProfile,
        approver: approval
          ? { fullName: approval.approver.fullName, role: approval.approver.role, decidedAt: approval.decidedAt, remarks: approval.remarks }
          : null,
      },
    });
  })
);

// POST /api/outpasses/:id/verify-exit — Atomic exit confirmation + idempotency + IN-SCAN issuance
router.post(
  '/:id/verify-exit',
  requireRoles('SECURITY_GUARD'),
  validateBody(confirmGateSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const policy = await getOutpassPolicy();
    const now = new Date();
    const guardUserId = req.user!.id;
    const guardProfileId = req.user!.securityGuardProfileId;
    const { verificationMethod, identityChecked, exceptionType, exceptionReason, idempotencyKey } = req.body;
    const isManual = verificationMethod === 'MANUAL';

    if (!identityChecked) {
      throw new AppError('Student identity check must be confirmed before recording exit.', 400);
    }
    if (isManual && !exceptionReason && !req.body.notes) {
      throw new AppError('A mandatory reason is required for manual exit verification.', 400);
    }
    const notes = req.body.notes || (isManual ? `Manual exit (${exceptionType || 'OTHER'}): ${exceptionReason}` : 'OUT-SCAN verified — student exited campus.');

    // Idempotency replay check (protects against network retries after timeout)
    if (idempotencyKey && getDataMode() === 'postgresql') {
      const existingVer = await prisma.outpassVerification.findUnique({ where: { idempotencyKey } });
      if (existingVer) {
        const existingOp = await prisma.outpassRequest.findUnique({
          where: { id: existingVer.outpassRequestId },
          include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
        });
        const gp = guardProfileId ? await prisma.securityGuardProfile.findUnique({ where: { id: guardProfileId } }) : null;
        return sendSuccess(res, {
          verification: existingVer,
          outpass: existingOp ? { ...(await formatOutpassForClient(existingOp, false)), student: existingOp.studentProfile } : null,
          guardName: req.user!.fullName,
          guardId: gp?.guardId || 'GRD-MAIN-01',
          gateLocation: existingVer.gateLocation || gp?.gateLocation || 'Main Campus Gate',
          inScanIssued: true,
          idempotentReplay: true,
        }, { message: 'Exit already recorded (duplicate retry safely ignored).' });
      }
    }

    const rawReturnToken = generateRawToken('in');
    const returnTokenHash = hashToken(rawReturnToken);
    const returnTokenEnc = encryptQrToken(rawReturnToken);

    if (getDataMode() === 'demo-fallback') {
      const op: any = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'OUT_SCAN', outpassCode: op.outpassCode }, 'EXIT', now, policy.earlyGraceMinutes);
      if (!evaluation.valid) {
        if (evaluation.verificationStatus === 'ALREADY_EXITED') throw new ConflictError(evaluation.message);
        throw new AppError(evaluation.message, 400);
      }
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === guardProfileId || g.userId === guardUserId);
      op.status = 'EXITED';
      op.exitedAt = now.toISOString();
      op.exitVerifiedAt = now.toISOString();
      op.exitVerifiedById = guardUserId;
      op.exitTokenUsedAt = now.toISOString();
      op.exitTokenEnc = null;
      op.exitGate = req.body.gateLocation || gp?.gateLocation || 'Main Campus Gate';
      op.exitMethod = verificationMethod;
      op.returnTokenHash = returnTokenHash;
      op.returnTokenEnc = returnTokenEnc;
      op.returnTokenUsedAt = null;
      const verification = {
        id: demoStore.makeId('opver'),
        outpassRequestId: op.id,
        studentProfileId: op.studentProfileId,
        securityGuardProfileId: gp?.id || null,
        verifiedByUserId: guardUserId,
        verificationType: 'EXIT' as const,
        verificationStatus: (isManual ? 'MANUAL_VERIFIED' : 'VALID') as any,
        notes,
        verifiedAt: now.toISOString(),
        createdAt: now.toISOString(),
      };
      demoStore.outpassVerifications.unshift(verification);
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      return sendSuccess(res, {
        verification,
        outpass: { ...(await formatOutpassForClient(op, false)), student: sp ? demoStore.hydrateStudent(sp) : null },
        guardName: req.user!.fullName,
        guardId: gp?.guardId || 'GRD-MAIN-01',
        gateLocation: op.exitGate,
        inScanIssued: true,
      }, { statusCode: 201, message: 'Student exit verified! OUT-SCAN QR invalidated and IN-SCAN QR generated for return.' });
    }

    // Pre-fetch read-only context outside transaction to minimize row-lock hold time over remote DB
    const [opPre, gp] = await Promise.all([
      prisma.outpassRequest.findUnique({
        where: { id },
        include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
      }),
      guardProfileId ? prisma.securityGuardProfile.findUnique({ where: { id: guardProfileId } }) : Promise.resolve(null),
    ]);
    if (!opPre) throw new NotFoundError('Outpass not found.');
    const preEval = evaluateTwoStageScan(opPre, { kind: 'OUT_SCAN', outpassCode: opPre.outpassCode }, 'EXIT', now, policy.earlyGraceMinutes);
    if (!preEval.valid) {
      if (preEval.verificationStatus === 'ALREADY_EXITED') throw new ConflictError(preEval.message);
      throw new AppError(preEval.message, 400);
    }
    const gate = req.body.gateLocation || gp?.gateLocation || 'Main Campus Gate';

    const result = await prisma.$transaction(async (tx) => {
      // Atomic transition: only succeeds once while APPROVED, not revoked, not archived, and exitTokenUsedAt IS NULL
      const locked = await tx.outpassRequest.updateMany({
        where: { id, status: 'APPROVED', deletedAt: null, revokedAt: null, exitTokenUsedAt: null, exitedAt: null },
        data: {
          status: 'EXITED',
          exitedAt: now,
          exitVerifiedAt: now,
          exitVerifiedById: guardUserId,
          exitTokenUsedAt: now,
          exitTokenEnc: null,
          exitGate: gate,
          exitMethod: verificationMethod,
          returnTokenHash,
          returnTokenEnc,
          returnTokenUsedAt: null,
          version: { increment: 1 },
        },
      });
      if (locked.count === 0) {
        throw new ConflictError('Exit conflict: OUT-SCAN QR has already been consumed for exit.');
      }

      const [verification] = await Promise.all([
        tx.outpassVerification.create({
          data: {
            outpassRequestId: id,
            studentProfileId: opPre.studentProfileId,
            securityGuardProfileId: gp?.id || null,
            verifiedByUserId: guardUserId,
            verificationType: 'EXIT',
            verificationStatus: isManual ? 'MANUAL_VERIFIED' : 'VALID',
            verificationMethod,
            gateLocation: gate,
            identityChecked: true,
            exceptionReason: exceptionReason || null,
            idempotencyKey: idempotencyKey || null,
            notes,
            verifiedAt: now,
          },
        }),
        tx.outpassQRToken.updateMany({
          where: { outpassRequestId: id, stage: 'OUT_SCAN', usedAt: null, revokedAt: null },
          data: { usedAt: now },
        }),
        tx.outpassQRToken.create({
          data: {
            outpassRequestId: id,
            stage: 'IN_SCAN',
            tokenHash: returnTokenHash,
            tokenEnc: returnTokenEnc,
            issuedById: guardUserId,
          },
        }),
        ...(isManual
          ? [
              tx.outpassException.create({
                data: {
                  outpassRequestId: id,
                  exceptionType: exceptionType || 'NO_SMARTPHONE',
                  reason: exceptionReason || notes,
                  notes,
                  reportedById: guardUserId,
                  reportedByRole: 'SECURITY_GUARD',
                },
              }),
            ]
          : []),
        recordOutpassStatusHistory(tx, {
          outpassRequestId: id,
          previousStatus: 'APPROVED',
          newStatus: 'EXITED',
          changedById: guardUserId,
          changedByRole: 'SECURITY_GUARD',
          reason: notes,
          metadata: { gate, verificationMethod },
        }),
        recordOutpassAudit(tx, {
          outpassRequestId: id,
          action: isManual ? 'EXIT_VERIFIED_MANUAL' : 'EXIT_VERIFIED_QR',
          previousState: 'APPROVED',
          newState: 'EXITED',
          actorUserId: guardUserId,
          actorRole: 'SECURITY_GUARD',
          verificationMethod,
          reason: notes,
          metadata: { gate, exceptionType: exceptionType || null },
        }),
      ]);

      return {
        verification,
        outpass: {
          ...(await formatOutpassForClient(
            {
              ...opPre,
              status: 'EXITED',
              exitedAt: now,
              exitVerifiedAt: now,
              exitVerifiedById: guardUserId,
              exitTokenUsedAt: now,
              exitTokenEnc: null,
              exitGate: gate,
              exitMethod: verificationMethod,
              returnTokenHash,
              returnTokenEnc,
              returnTokenUsedAt: null,
              version: opPre.version + 1,
            },
            false
          )),
          student: opPre.studentProfile,
        },
        guardName: req.user!.fullName,
        guardId: gp?.guardId || 'GRD-MAIN-01',
        gateLocation: gate,
        inScanIssued: true,
      };
    });

    // Non-blocking notification — failure never reverts gate exit confirmation
    const exStudent = await prisma.studentProfile.findUnique({ where: { id: result.outpass.studentProfileId }, select: { userId: true } });
    if (exStudent) {
      await createNotificationsForUsers([exStudent.userId], {
        title: `Exit Verified: ${result.outpass.outpassCode}`,
        message: `Your campus exit via ${result.gateLocation} was confirmed (${verificationMethod}). Your IN-SCAN QR is now ready for return.`,
        category: 'OUTPASS',
        linkPath: '/student/outpass',
        outpassRequestId: id,
        dedupeKey: `op-exit:${id}`,
      });
    }
    return sendSuccess(res, result, {
      statusCode: 201,
      message: 'Student exit verified! OUT-SCAN QR invalidated and IN-SCAN QR generated for return.',
    });
  })
);

// POST /api/outpasses/:id/verify-return — Atomic return confirmation (supports alternate gate, late flag, idempotency, COMPLETED status)
router.post(
  '/:id/verify-return',
  requireRoles('SECURITY_GUARD'),
  validateBody(confirmGateSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const policy = await getOutpassPolicy();
    const now = new Date();
    const guardUserId = req.user!.id;
    const guardProfileId = req.user!.securityGuardProfileId;
    const { verificationMethod, identityChecked, exceptionType, exceptionReason, idempotencyKey } = req.body;
    const isManual = verificationMethod === 'MANUAL' || verificationMethod === 'ASSISTED_RETURN';

    if (!identityChecked) {
      throw new AppError('Student identity check must be confirmed before recording return.', 400);
    }
    if (isManual && !exceptionReason && !req.body.notes) {
      throw new AppError('A mandatory reason is required for manual or assisted return verification.', 400);
    }

    if (idempotencyKey && getDataMode() === 'postgresql') {
      const existingVer = await prisma.outpassVerification.findUnique({ where: { idempotencyKey } });
      if (existingVer) {
        const existingOp = await prisma.outpassRequest.findUnique({
          where: { id: existingVer.outpassRequestId },
          include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
        });
        const gp = guardProfileId ? await prisma.securityGuardProfile.findUnique({ where: { id: guardProfileId } }) : null;
        return sendSuccess(res, {
          verification: existingVer,
          outpass: existingOp ? { ...(await formatOutpassForClient(existingOp, false)), student: existingOp.studentProfile } : null,
          guardName: req.user!.fullName,
          guardId: gp?.guardId || 'GRD-MAIN-01',
          gateLocation: existingVer.gateLocation || gp?.gateLocation || 'Main Campus Gate',
          idempotentReplay: true,
        }, { message: 'Return already recorded (duplicate retry safely ignored).' });
      }
    }

    const notes = req.body.notes || (isManual ? `Manual/Assisted return (${exceptionType || 'OTHER'}): ${exceptionReason}` : 'IN-SCAN verified — student returned to campus.');

    if (getDataMode() === 'demo-fallback') {
      const op: any = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'IN_SCAN', outpassCode: op.outpassCode }, 'RETURN', now, policy.earlyGraceMinutes);
      if (!evaluation.valid) {
        if (evaluation.verificationStatus === 'ALREADY_RETURNED') throw new ConflictError(evaluation.message);
        throw new AppError(evaluation.message, 400);
      }
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === guardProfileId || g.userId === guardUserId);
      const gate = req.body.gateLocation || gp?.gateLocation || 'Main Campus Gate';
      const lateMinutes = Math.max(0, Math.round((now.getTime() - new Date(op.expectedReturnAt).getTime()) / 60_000));
      op.status = 'COMPLETED';
      op.returnedAt = now.toISOString();
      op.actualReturnAt = now.toISOString();
      op.returnVerifiedAt = now.toISOString();
      op.returnVerifiedById = guardUserId;
      op.returnTokenUsedAt = now.toISOString();
      op.returnTokenEnc = null;
      op.returnGate = gate;
      op.returnMethod = verificationMethod;
      op.isOverdue = false;
      op.isLateReturn = lateMinutes > 0;
      op.lateMinutes = lateMinutes;
      const verification = {
        id: demoStore.makeId('opver'),
        outpassRequestId: op.id,
        studentProfileId: op.studentProfileId,
        securityGuardProfileId: gp?.id || null,
        verifiedByUserId: guardUserId,
        verificationType: 'RETURN' as const,
        verificationStatus: (lateMinutes > 0 ? 'LATE_RETURN' : isManual ? 'MANUAL_VERIFIED' : 'VALID') as any,
        notes,
        verifiedAt: now.toISOString(),
        createdAt: now.toISOString(),
      };
      demoStore.outpassVerifications.unshift(verification);
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      return sendSuccess(res, {
        verification,
        outpass: { ...(await formatOutpassForClient(op, false)), student: sp ? demoStore.hydrateStudent(sp) : null },
        guardName: req.user!.fullName,
        guardId: gp?.guardId || 'GRD-MAIN-01',
        gateLocation: gate,
      }, { statusCode: 201, message: 'Student return verified! Outpass marked Completed.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({
        where: { id },
        include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
      });
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'IN_SCAN', outpassCode: op.outpassCode }, 'RETURN', now, policy.earlyGraceMinutes);
      if (!evaluation.valid) {
        if (evaluation.verificationStatus === 'ALREADY_RETURNED') throw new ConflictError(evaluation.message);
        throw new AppError(evaluation.message, 400);
      }

      const gp = guardProfileId ? await tx.securityGuardProfile.findUnique({ where: { id: guardProfileId } }) : null;
      const gate = req.body.gateLocation || gp?.gateLocation || 'Main Campus Gate';
      const lateMinutes = Math.max(0, Math.round((now.getTime() - op.expectedReturnAt.getTime()) / 60_000));
      const isLate = lateMinutes > 0;
      const altGate = Boolean(op.exitGate && gate && op.exitGate.toLowerCase() !== gate.toLowerCase());

      // Atomic transition: only succeeds once while EXITED with exit recorded and returnTokenUsedAt IS NULL
      const locked = await tx.outpassRequest.updateMany({
        where: { id, status: 'EXITED', exitedAt: { not: null }, returnTokenUsedAt: null, returnedAt: null },
        data: {
          status: 'COMPLETED',
          returnedAt: now,
          actualReturnAt: now,
          returnVerifiedAt: now,
          returnVerifiedById: guardUserId,
          returnTokenUsedAt: now,
          returnTokenEnc: null,
          returnGate: gate,
          returnMethod: verificationMethod,
          isOverdue: false,
          isLateReturn: isLate,
          lateMinutes,
          version: { increment: 1 },
        },
      });
      if (locked.count === 0) {
        throw new ConflictError('Return conflict: IN-SCAN QR has already been consumed.');
      }

      await tx.outpassQRToken.updateMany({
        where: { outpassRequestId: id, stage: 'IN_SCAN', usedAt: null, revokedAt: null },
        data: { usedAt: now },
      });

      const verStatus = isLate ? 'LATE_RETURN' : isManual ? 'MANUAL_VERIFIED' : 'VALID';
      const verification = await tx.outpassVerification.create({
        data: {
          outpassRequestId: id,
          studentProfileId: op.studentProfileId,
          securityGuardProfileId: gp?.id || null,
          verifiedByUserId: guardUserId,
          verificationType: 'RETURN',
          verificationStatus: verStatus,
          verificationMethod,
          gateLocation: gate,
          identityChecked: true,
          exceptionReason: exceptionReason || null,
          lateMinutes: isLate ? lateMinutes : null,
          idempotencyKey: idempotencyKey || null,
          notes: altGate ? `${notes} (Alternative return gate: ${gate})` : notes,
          verifiedAt: now,
        },
      });

      if (isManual || isLate || altGate) {
        await tx.outpassException.create({
          data: {
            outpassRequestId: id,
            exceptionType: exceptionType || (isLate ? 'LATE_RETURN' : altGate ? 'ALTERNATIVE_GATE' : 'ASSISTED_RETURN'),
            reason: exceptionReason || (isLate ? `Late return by ${lateMinutes} minutes.` : altGate ? `Returned via alternative gate ${gate}.` : notes),
            notes,
            reportedById: guardUserId,
            reportedByRole: 'SECURITY_GUARD',
          },
        });
      }

      await recordOutpassStatusHistory(tx, {
        outpassRequestId: id,
        previousStatus: 'EXITED',
        newStatus: 'COMPLETED',
        changedById: guardUserId,
        changedByRole: 'SECURITY_GUARD',
        reason: notes,
        metadata: { gate, verificationMethod, isLate, lateMinutes, altGate },
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: isLate ? 'RETURN_VERIFIED_LATE' : isManual ? 'RETURN_VERIFIED_MANUAL' : 'RETURN_VERIFIED_QR',
        previousState: 'EXITED',
        newState: 'COMPLETED',
        actorUserId: guardUserId,
        actorRole: 'SECURITY_GUARD',
        verificationMethod,
        reason: notes,
        metadata: { gate, isLate, lateMinutes, altGate },
      });

      const refreshed = await tx.outpassRequest.findUniqueOrThrow({ where: { id } });
      return {
        verification,
        isLate,
        lateMinutes,
        altGate,
        outpass: { ...(await formatOutpassForClient(refreshed, false)), student: op.studentProfile },
        guardName: req.user!.fullName,
        guardId: gp?.guardId || 'GRD-MAIN-01',
        gateLocation: gate,
      };
    });

    const rtStudent = await prisma.studentProfile.findUnique({ where: { id: result.outpass.studentProfileId }, select: { userId: true } });
    if (rtStudent) {
      await createNotificationsForUsers([rtStudent.userId], {
        title: `Return Verified: ${result.outpass.outpassCode}`,
        message: result.isLate
          ? `Welcome back. Return recorded via ${result.gateLocation} (${result.lateMinutes} min late). Outpass Completed.`
          : `Welcome back! Return recorded via ${result.gateLocation}. Outpass Completed.`,
        category: 'OUTPASS',
        linkPath: '/student/outpass',
        outpassRequestId: id,
        dedupeKey: `op-return:${id}`,
      });
    }
    return sendSuccess(res, result, {
      statusCode: 201,
      message: result.isLate
        ? `Student return verified (${result.lateMinutes} min LATE). IN-SCAN QR invalidated. Status: Completed.`
        : 'Student return verified! IN-SCAN QR invalidated. Status: Completed.',
    });
  })
);

// POST /api/outpasses/:id/investigation — Warden/Admin investigation remarks on overdue/exceptional outpasses
router.post(
  '/:id/investigation',
  requireRoles('WARDEN', 'ADMIN'),
  validateBody(investigationSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { remarks, exceptionType } = req.body;
    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op) throw new NotFoundError('Outpass not found.');
      const resOp = await tx.outpassRequest.update({
        where: { id },
        data: { investigationRemarks: remarks, version: { increment: 1 } },
      });
      await tx.outpassException.create({
        data: {
          outpassRequestId: id,
          exceptionType: exceptionType || (op.isOverdue ? 'LATE_RETURN' : 'OTHER'),
          reason: remarks,
          reportedById: req.user!.id,
          reportedByRole: req.user!.role,
        },
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: 'INVESTIGATION_REMARK_ADDED',
        previousState: op.status,
        newState: op.status,
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason: remarks,
      });
      return resOp;
    });
    return sendSuccess(res, await formatOutpassForClient(updated, false), { message: 'Investigation remark saved.' });
  })
);

// POST /api/outpasses/:id/corrections — Additive correction (never overwrites original verification rows!)
router.post(
  '/:id/corrections',
  requireRoles('ADMIN', 'WARDEN'),
  validateBody(correctionSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { targetVerificationId, correctionType, previousValue, newValue, reason, actualReturnAt, gateLocation, markCompleted } = req.body;
    if (req.user?.role === 'WARDEN' && correctionType !== 'ASSISTED_RETURN_RECORD') {
      throw new ForbiddenError('Only Admin can perform administrative record corrections.');
    }

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id }, include: { studentProfile: { select: { userId: true } } } });
      if (!op) throw new NotFoundError('Outpass not found.');

      const correction = await tx.outpassCorrection.create({
        data: {
          outpassRequestId: id,
          targetVerificationId: targetVerificationId || null,
          correctionType,
          previousValue: previousValue ?? op.status,
          newValue,
          reason,
          requestedById: req.user!.id,
          approvedById: req.user!.id,
        },
      });

      // If assisted/forgotten return completion is authorized, preserve original exit & append ADMIN_CORRECTION verification
      if (correctionType === 'ASSISTED_RETURN_RECORD' || markCompleted) {
        if (!op.exitedAt && !op.exitVerifiedAt) {
          throw new AppError('Cannot record assisted return before an exit exists.', 400);
        }
        const retTime = actualReturnAt ? new Date(actualReturnAt) : now;
        const lateMinutes = Math.max(0, Math.round((retTime.getTime() - op.expectedReturnAt.getTime()) / 60_000));
        await tx.outpassVerification.create({
          data: {
            outpassRequestId: id,
            studentProfileId: op.studentProfileId,
            verifiedByUserId: req.user!.id,
            verificationType: 'RETURN',
            verificationStatus: 'MANUAL_VERIFIED',
            verificationMethod: correctionType === 'ASSISTED_RETURN_RECORD' ? 'ASSISTED_RETURN' : 'ADMIN_CORRECTION',
            gateLocation: gateLocation || 'Admin Authorized Resolution',
            identityChecked: true,
            exceptionReason: reason,
            lateMinutes: lateMinutes > 0 ? lateMinutes : null,
            notes: `Additive correction: ${reason}`,
            verifiedAt: retTime,
          },
        });
        await tx.outpassQRToken.updateMany({
          where: { outpassRequestId: id, stage: 'IN_SCAN', usedAt: null, revokedAt: null },
          data: { revokedAt: now, revokeReason: `Resolved via correction: ${reason}` },
        });
        await tx.outpassRequest.update({
          where: { id },
          data: {
            status: 'COMPLETED',
            returnedAt: retTime,
            actualReturnAt: retTime,
            returnVerifiedAt: retTime,
            returnVerifiedById: req.user!.id,
            returnTokenEnc: null,
            returnGate: gateLocation || 'Admin Authorized Resolution',
            returnMethod: correctionType === 'ASSISTED_RETURN_RECORD' ? 'ASSISTED_RETURN' : 'ADMIN_CORRECTION',
            isOverdue: false,
            isLateReturn: lateMinutes > 0,
            lateMinutes,
            version: { increment: 1 },
          },
        });
        await recordOutpassStatusHistory(tx, {
          outpassRequestId: id,
          previousStatus: op.status,
          newStatus: 'COMPLETED',
          changedById: req.user!.id,
          changedByRole: req.user!.role,
          reason: `Correction (${correctionType}): ${reason}`,
        });
      }

      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: `CORRECTION_${correctionType}`,
        previousState: previousValue ?? op.status,
        newState: newValue,
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        verificationMethod: 'ADMIN_CORRECTION',
        reason,
      });

      return { correction, studentUserId: op.studentProfile.userId, outpassCode: op.outpassCode };
    });

    await createNotificationsForUsers([result.studentUserId], {
      title: `Outpass Updated: ${result.outpassCode}`,
      message: `Authorized correction applied (${correctionType}). Reason: ${reason}`,
      category: 'OUTPASS',
      linkPath: '/student/outpass',
      outpassRequestId: id,
      dedupeKey: `op-corr:${result.correction.id}`,
    });

    return sendSuccess(res, result.correction, { statusCode: 201, message: 'Correction recorded while preserving original audit history.' });
  })
);

// POST /api/outpasses/run-overdue-check — Admin/Warden manual trigger for overdue sweep (idempotent)
router.post(
  '/run-overdue-check',
  requireRoles('ADMIN', 'WARDEN'),
  asyncHandler(async (_req, res) => {
    const result = await runOverdueMonitor();
    return sendSuccess(res, result, { message: `Overdue scan complete (${result.newlyFlagged} newly flagged).` });
  })
);

// DELETE /api/outpasses/:id — Safe soft-delete / archival preserving ALL approval, audit & gate verification history
router.delete(
  '/:id',
  requireRoles('STUDENT', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const reason = String(req.body?.reason || req.query?.reason || 'Archived by user').trim();
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const op: any = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      if (req.user?.role === 'STUDENT') {
        if (op.studentProfileId !== req.user.studentProfileId) {
          throw new ForbiddenError('You can only delete your own outpass requests.');
        }
        if (['APPROVED', 'EXITED', 'RETURNED', 'COMPLETED'].includes(op.status)) {
          throw new AppError('Approved or verified outpasses cannot be deleted by students. Contact Admin if needed.', 400);
        }
      }
      op.deletedAt = now.toISOString();
      op.deletedById = req.user!.id;
      op.deleteReason = reason;
      op.exitTokenEnc = null;
      op.returnTokenEnc = null;
      demoStore.accountAuditLogs.unshift({
        id: demoStore.makeId('aaud'),
        actorUserId: req.user!.id,
        targetUserId: null,
        action: 'OUTPASS_ARCHIVED',
        details: `Archived outpass ${op.outpassCode} (audit history preserved). Reason: ${reason}`,
        createdAt: now.toISOString(),
      });
      return sendSuccess(res, { id, archived: true }, { message: `Outpass ${op.outpassCode} archived safely (audit history preserved).` });
    }

    const op = await prisma.outpassRequest.findUnique({ where: { id } });
    if (!op) throw new NotFoundError('Outpass not found.');
    if (req.user?.role === 'STUDENT') {
      if (op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You can only delete your own outpass requests.');
      }
      if (['APPROVED', 'EXITED', 'RETURNED', 'COMPLETED'].includes(op.status)) {
        throw new AppError('Approved or verified outpasses cannot be deleted by students. Contact Admin if needed.', 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.outpassRequest.update({
        where: { id },
        data: {
          deletedAt: now,
          deletedById: req.user!.id,
          deleteReason: reason,
          exitTokenEnc: null,
          returnTokenEnc: null,
          version: { increment: 1 },
        },
      });
      await tx.outpassQRToken.updateMany({
        where: { outpassRequestId: id, usedAt: null, revokedAt: null },
        data: { revokedAt: now, revokeReason: `Outpass archived: ${reason}` },
      });
      await recordOutpassAudit(tx, {
        outpassRequestId: id,
        action: 'OUTPASS_ARCHIVED',
        previousState: op.status,
        newState: 'ARCHIVED',
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason,
      });
      await tx.accountAuditLog.create({
        data: {
          actorUserId: req.user!.id,
          action: 'OUTPASS_ARCHIVED',
          details: `Archived outpass ${op.outpassCode} (audit & gate history preserved). Reason: ${reason}`,
        },
      });
    });

    return sendSuccess(res, { id, archived: true }, { message: `Outpass ${op.outpassCode} archived safely (audit history preserved).` });
  })
);

export default router;
