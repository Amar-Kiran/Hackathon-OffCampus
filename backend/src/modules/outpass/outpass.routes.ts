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

const router = Router();

const createOutpassSchema = z.object({
  studentProfileId: z.string().min(1).optional(),
  reason: z.string().min(5, 'Please provide a clear reason (at least 5 characters).').max(400),
  destination: z.string().min(2, 'Destination is required.').max(200),
  departureAt: z.string().min(1, 'Departure date/time is required.'),
  expectedReturnAt: z.string().min(1, 'Expected return date/time is required.'),
  remarks: z.string().max(400).optional(),
});

const decisionSchema = z.object({
  approverUserId: z.string().optional(),
  remarks: z.string().max(400).optional(),
});

const rejectSchema = z.object({
  approverUserId: z.string().optional(),
  reason: z.string().min(5, 'A rejection reason is mandatory (at least 5 characters).').max(400),
});

const verifyQrSchema = z.object({
  qrData: z.string().min(3, 'Scan or enter a valid Outpass QR code or ID.'),
  expectedType: z.enum(['EXIT', 'RETURN', 'AUTO']).optional().default('AUTO'),
});

const confirmGateSchema = z.object({
  notes: z.string().max(300).optional(),
});

const EARLY_GRACE_MS = 60 * 60 * 1000; // Allow exit scan up to 1 hour before departure time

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

  if (op.status === 'APPROVED' && !op.deletedAt && !op.exitTokenUsedAt && !op.exitedAt && !isExpired) {
    activeQrStage = 'OUT_SCAN';
    if (includeQr) {
      const rawExit = decryptQrToken(exitTokenEnc);
      if (rawExit) {
        displayToken = rawExit;
        exitQrDataUrl = await renderQrDataUrl(
          JSON.stringify({ type: 'OUTPASS', kind: 'OUT_SCAN', outpassCode: op.outpassCode, token: rawExit })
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
          JSON.stringify({ type: 'OUTPASS', kind: 'IN_SCAN', outpassCode: op.outpassCode, token: rawReturn })
        );
      }
    }
  }

  return {
    ...safe,
    isExpired,
    activeQrStage,
    exitQrDataUrl,
    returnQrDataUrl,
    // Kept for legacy UI compatibility (points to active stage QR)
    qrDataUrl: exitQrDataUrl || returnQrDataUrl,
    // Provided ONLY to authorized student owner/admin/warden for no-camera testing
    activeStageToken: displayToken,
  };
}

function evaluateTwoStageScan(
  op: any,
  scanned: { kind?: 'OUT_SCAN' | 'IN_SCAN'; token?: string; outpassCode?: string },
  expectedType: 'EXIT' | 'RETURN' | 'AUTO',
  now: Date
): {
  valid: boolean;
  verificationStatus:
    | 'VALID'
    | 'INVALID'
    | 'EXPIRED'
    | 'CANCELLED'
    | 'REJECTED'
    | 'ALREADY_EXITED'
    | 'ALREADY_RETURNED'
    | 'NO_EXIT_FOUND';
  recommendedAction: 'EXIT' | 'RETURN' | 'NONE';
  stage: 'OUT_SCAN' | 'IN_SCAN' | 'NONE';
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
  if (op.status === 'CANCELLED') {
    return {
      valid: false,
      verificationStatus: 'CANCELLED',
      recommendedAction: 'NONE',
      stage: 'NONE',
      message: 'Outpass cancelled by student. Do not authorize exit.',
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
      message: 'Outpass is still pending Warden approval. No QR issued yet.',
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
      message: 'Invalid or unrecognized outpass QR token.',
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

  // Case 1: Explicit IN_SCAN token scanned
  if (matchedReturnToken || scanned.kind === 'IN_SCAN') {
    if (op.status !== 'EXITED' && !op.exitedAt && !op.exitVerifiedAt) {
      return {
        valid: false,
        verificationStatus: 'NO_EXIT_FOUND',
        recommendedAction: 'NONE',
        stage: 'IN_SCAN',
        message: 'IN-SCAN cannot be used before exit verification.',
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
    const late = now.getTime() > new Date(op.expectedReturnAt).getTime();
    return {
      valid: true,
      verificationStatus: 'VALID',
      recommendedAction: 'RETURN',
      stage: 'IN_SCAN',
      message: late
        ? 'Valid IN-SCAN QR (LATE RETURN — past expected return time). Confirm to mark Returned.'
        : 'Valid IN-SCAN QR! Ready to confirm student return to campus.',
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
        message: 'This is an OUT-SCAN (exit) QR code. Record exit first before return.',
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
    if (now.getTime() < dep - EARLY_GRACE_MS) {
      return {
        valid: false,
        verificationStatus: 'INVALID',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'Outpass is not yet active (current time is before approved departure window).',
      };
    }
    return {
      valid: true,
      verificationStatus: 'VALID',
      recommendedAction: 'EXIT',
      stage: 'OUT_SCAN',
      message: 'Valid OUT-SCAN QR! Ready to confirm student exit.',
    };
  }

  // Case 3: Lookup by Outpass ID (no-camera fallback) — infer current stage strictly
  if (op.status === 'APPROVED' && !op.exitedAt && !op.exitTokenUsedAt) {
    if (expectedType === 'RETURN') {
      return {
        valid: false,
        verificationStatus: 'NO_EXIT_FOUND',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'No exit record found yet. Complete OUT-SCAN before IN-SCAN.',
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
    if (now.getTime() < dep - EARLY_GRACE_MS) {
      return {
        valid: false,
        verificationStatus: 'INVALID',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'Outpass is not yet active (before approved departure window).',
      };
    }
    return {
      valid: true,
      verificationStatus: 'VALID',
      recommendedAction: 'EXIT',
      stage: 'OUT_SCAN',
      message: 'Valid approved outpass (OUT-SCAN stage). Ready to confirm student exit.',
    };
  }

  if (op.status === 'EXITED' && !op.returnedAt && !op.returnTokenUsedAt) {
    if (expectedType === 'EXIT') {
      return {
        valid: false,
        verificationStatus: 'ALREADY_EXITED',
        recommendedAction: 'NONE',
        stage: 'OUT_SCAN',
        message: 'OUT-SCAN already completed. Use IN-SCAN to verify student return.',
      };
    }
    const late = now.getTime() > new Date(op.expectedReturnAt).getTime();
    return {
      valid: true,
      verificationStatus: 'VALID',
      recommendedAction: 'RETURN',
      stage: 'IN_SCAN',
      message: late
        ? 'Valid IN-SCAN stage (LATE RETURN). Confirm to mark Returned.'
        : 'Valid IN-SCAN stage! Ready to confirm student return.',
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

// GET /api/outpasses
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const requestedStudentId = String(req.query.studentProfileId || '').trim();
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();
    const includeArchived = req.user?.role === 'ADMIN' && req.query.includeArchived === 'true';

    // Enforce strict scoping: students can only read their own outpasses
    const effectiveStudentId =
      req.user?.role === 'STUDENT' ? req.user.studentProfileId || '' : requestedStudentId;

    const includeQr = req.user?.role !== 'SECURITY_GUARD';

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.outpasses
        .filter((o) => includeArchived || !o.deletedAt)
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
      if (status) items = items.filter((o) => o.status === status);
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
        ...(status ? { status: status as any } : {}),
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
        approvals: { include: { approver: { select: { fullName: true, role: true } } } },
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

// POST /api/outpasses — Student submits request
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

    const { reason, destination, departureAt, expectedReturnAt, remarks } = req.body;
    const depDate = new Date(departureAt);
    const retDate = new Date(expectedReturnAt);

    if (Number.isNaN(depDate.getTime()) || Number.isNaN(retDate.getTime())) {
      throw new AppError('Invalid departure or return date/time.', 400);
    }
    if (retDate.getTime() <= depDate.getTime()) {
      throw new AppError('Expected return time must be later than departure time.', 400);
    }

    const outpassCode = generateCode('OP');

    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      if (!sp) throw new NotFoundError('Student profile not found.');
      const item = {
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
        status: 'PENDING' as const,
        verificationToken: null,
        exitTokenHash: null,
        exitTokenEnc: null,
        exitTokenUsedAt: null,
        exitVerifiedAt: null,
        exitVerifiedById: null,
        returnTokenHash: null,
        returnTokenEnc: null,
        returnTokenUsedAt: null,
        returnVerifiedAt: null,
        returnVerifiedById: null,
        createdAt: new Date().toISOString(),
      };
      demoStore.outpasses.unshift(item);
      await createNotificationsForRoles(['WARDEN'], {
        title: `New Outpass Request: ${outpassCode}`,
        message: `${req.user?.fullName || 'Student'} requested leave to ${destination}.`,
        category: 'OUTPASS',
        linkPath: '/warden/outpasses',
      });
      return sendSuccess(
        res,
        await formatOutpassForClient({ ...item, student: demoStore.hydrateStudent(sp) }),
        { statusCode: 201, message: `Outpass request ${outpassCode} submitted for Warden approval.` }
      );
    }

    const item = await prisma.outpassRequest.create({
      data: {
        outpassCode,
        studentProfileId,
        reason,
        destination,
        departureAt: depDate,
        expectedReturnAt: retDate,
        remarks: remarks || null,
        status: 'PENDING',
      },
      include: { studentProfile: { include: { user: true, department: true } } },
    });
    await createNotificationsForRoles(['WARDEN'], {
      title: `New Outpass Request: ${outpassCode}`,
      message: `${req.user?.fullName || 'Student'} requested leave to ${destination}.`,
      category: 'OUTPASS',
      linkPath: '/warden/outpasses',
    });
    return sendSuccess(
      res,
      await formatOutpassForClient({ ...item, student: item.studentProfile }),
      { statusCode: 201, message: `Outpass request ${outpassCode} submitted for Warden approval.` }
    );
  })
);

// POST /api/outpasses/:id/approve — Warden/Admin approves & generates OUT-SCAN QR (NO IN-SCAN yet!)
router.post(
  '/:id/approve',
  requireRoles('WARDEN', 'ADMIN'),
  validateBody(decisionSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { remarks } = req.body;
    const approverUserId = req.user!.id;

    // Generate unique, unpredictable OUT-SCAN token only
    const rawExitToken = generateRawToken('out');
    const exitTokenHash = hashToken(rawExitToken);
    const exitTokenEnc = encryptQrToken(rawExitToken);

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new AppError(`Cannot approve an outpass with status ${op.status}.`, 400);
      }
      op.status = 'APPROVED';
      op.exitTokenHash = exitTokenHash;
      op.exitTokenEnc = exitTokenEnc;
      op.exitTokenUsedAt = null;
      op.returnTokenHash = null;
      op.returnTokenEnc = null;
      op.returnTokenUsedAt = null;
      if (remarks) op.remarks = remarks;

      demoStore.outpassApprovals.push({
        id: demoStore.makeId('opa'),
        outpassRequestId: op.id,
        approverUserId,
        decision: 'APPROVED' as const,
        remarks: remarks || 'Approved by Warden.',
        decidedAt: new Date().toISOString(),
      });
      return sendSuccess(res, await formatOutpassForClient(op, true), {
        message: `Outpass ${op.outpassCode} approved. OUT-SCAN QR is now available to the student.`,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new AppError(`Cannot approve an outpass with status ${op.status}.`, 400);
      }

      const resOp = await tx.outpassRequest.update({
        where: { id },
        data: {
          status: 'APPROVED',
          exitTokenHash,
          exitTokenEnc,
          exitTokenUsedAt: null,
          returnTokenHash: null,
          returnTokenEnc: null,
          returnTokenUsedAt: null,
          ...(remarks ? { remarks } : {}),
        },
      });
      await tx.outpassApproval.create({
        data: {
          outpassRequestId: id,
          approverUserId,
          decision: 'APPROVED',
          remarks: remarks || 'Approved by Warden.',
        },
      });
      return resOp;
    });

    const studentUser = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (studentUser) {
      await createNotificationsForUsers([studentUser.userId], {
        title: `Outpass Approved: ${updated.outpassCode}`,
        message: 'Your outpass was approved! Your OUT-SCAN QR code is now ready under My Outpasses.',
        category: 'OUTPASS',
        linkPath: '/student/outpass',
      });
    }
    return sendSuccess(res, await formatOutpassForClient(updated, true), {
      message: `Outpass ${updated.outpassCode} approved. OUT-SCAN QR is now available to the student.`,
    });
  })
);

// POST /api/outpasses/:id/reject — Warden/Admin rejects with mandatory reason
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
        throw new AppError(`Cannot reject an outpass with status ${op.status}.`, 400);
      }
      op.status = 'REJECTED';
      op.remarks = reason;
      demoStore.outpassApprovals.push({
        id: demoStore.makeId('opa'),
        outpassRequestId: op.id,
        approverUserId,
        decision: 'REJECTED' as const,
        remarks: reason,
        decidedAt: new Date().toISOString(),
      });
      return sendSuccess(res, await formatOutpassForClient(op, false), {
        message: `Outpass ${op.outpassCode} rejected.`,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({ where: { id } });
      if (!op) throw new NotFoundError('Outpass request not found.');
      if (op.status !== 'PENDING') {
        throw new AppError(`Cannot reject an outpass with status ${op.status}.`, 400);
      }
      const resOp = await tx.outpassRequest.update({
        where: { id },
        data: { status: 'REJECTED', remarks: reason },
      });
      await tx.outpassApproval.create({
        data: { outpassRequestId: id, approverUserId, decision: 'REJECTED', remarks: reason },
      });
      return resOp;
    });
    const rejStudent = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (rejStudent) {
      await createNotificationsForUsers([rejStudent.userId], {
        title: `Outpass Rejected: ${updated.outpassCode}`,
        message: `Reason: ${reason}`,
        category: 'OUTPASS',
        linkPath: '/student/outpass',
      });
    }
    return sendSuccess(res, await formatOutpassForClient(updated, false), {
      message: `Outpass ${updated.outpassCode} rejected.`,
    });
  })
);

// POST /api/outpasses/:id/cancel — Student owner cancels pending request
router.post(
  '/:id/cancel',
  requireRoles('STUDENT', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass request not found.');
      if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You can only cancel your own outpass request.');
      }
      if (op.status !== 'PENDING') throw new AppError('Only pending outpasses can be cancelled.', 400);
      op.status = 'CANCELLED';
      return sendSuccess(res, await formatOutpassForClient(op, false), { message: 'Outpass cancelled.' });
    }
    const op = await prisma.outpassRequest.findUnique({ where: { id } });
    if (!op) throw new NotFoundError('Outpass request not found.');
    if (req.user?.role === 'STUDENT' && op.studentProfileId !== req.user.studentProfileId) {
      throw new ForbiddenError('You can only cancel your own outpass request.');
    }
    if (op.status !== 'PENDING') throw new AppError('Only pending outpasses can be cancelled.', 400);
    const updated = await prisma.outpassRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
    const cancelledStudent = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (cancelledStudent) {
      await createNotificationsForUsers([cancelledStudent.userId], {
        title: `Outpass Cancelled: ${updated.outpassCode}`,
        message: 'Your outpass request has been cancelled.',
        category: 'OUTPASS',
        linkPath: '/student/outpass',
      });
    }
    return sendSuccess(res, await formatOutpassForClient(updated, false), { message: 'Outpass cancelled.' });
  })
);

// POST /api/outpasses/verify — Warden quick lookup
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
        message: valid
          ? `Active approved outpass (${op.status}).`
          : `Outpass is not currently active for travel (status: ${op.status}).`,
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
    const valid = op.status === 'APPROVED' || op.status === 'EXITED';
    return sendSuccess(res, {
      valid,
      message: valid
        ? `Active approved outpass (${op.status}).`
        : `Outpass is not currently active for travel (status: ${op.status}).`,
      outpass: await formatOutpassForClient({ ...op, student: op.studentProfile }, false),
    });
  })
);

// POST /api/outpasses/verify-qr — Security Guard two-stage QR validation (read-only)
router.post(
  '/verify-qr',
  requireRoles('SECURITY_GUARD', 'ADMIN'),
  validateBody(verifyQrSchema),
  asyncHandler(async (req, res) => {
    const { qrData, expectedType } = req.body;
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
        return sendSuccess(res, {
          valid: false,
          verificationStatus: 'INVALID',
          recommendedAction: 'NONE',
          stage: 'NONE',
          message: 'Invalid QR code — no matching digital outpass found.',
          outpass: null,
        });
      }
      const evaluation = evaluateTwoStageScan(op, scanned, expectedType, now);
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      const approval = demoStore.outpassApprovals.find((a) => a.outpassRequestId === op.id);
      const approver = approval ? demoStore.users.find((u) => u.id === approval.approverUserId) : null;
      return sendSuccess(res, {
        ...evaluation,
        outpass: {
          ...(await formatOutpassForClient(op, false)),
          student: sp ? demoStore.hydrateStudent(sp) : null,
          approver: approver
            ? { fullName: approver.fullName, role: approver.role, decidedAt: approval?.decidedAt, remarks: approval?.remarks }
            : null,
        },
      });
    }

    const op = await prisma.outpassRequest.findFirst({
      where: {
        OR: [
          ...(tokenHash ? [{ exitTokenHash: tokenHash }, { returnTokenHash: tokenHash }] : []),
          ...(scanned.outpassCode ? [{ outpassCode: { equals: scanned.outpassCode, mode: 'insensitive' as const } }] : []),
        ],
      },
      include: {
        studentProfile: {
          include: {
            user: { select: { fullName: true, email: true, avatarUrl: true } },
            department: true,
          },
        },
        approvals: {
          include: { approver: { select: { fullName: true, role: true } } },
          orderBy: { decidedAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!op) {
      return sendSuccess(res, {
        valid: false,
        verificationStatus: 'INVALID',
        recommendedAction: 'NONE',
        stage: 'NONE',
        message: 'Invalid QR code — no matching digital outpass found.',
        outpass: null,
      });
    }
    const evaluation = evaluateTwoStageScan(op, scanned, expectedType, now);
    const approval = op.approvals[0];
    return sendSuccess(res, {
      ...evaluation,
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

// POST /api/outpasses/:id/verify-exit — Security Guard confirms exit, INVALIDATES OUT-SCAN, and GENERATES IN-SCAN!
router.post(
  '/:id/verify-exit',
  requireRoles('SECURITY_GUARD'),
  validateBody(confirmGateSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const now = new Date();
    const guardUserId = req.user!.id;
    const guardProfileId = req.user!.securityGuardProfileId;
    const notes = req.body.notes || 'OUT-SCAN verified — student exited campus.';

    // Separate one-time IN-SCAN QR token generated strictly upon exit confirmation
    const rawReturnToken = generateRawToken('in');
    const returnTokenHash = hashToken(rawReturnToken);
    const returnTokenEnc = encryptQrToken(rawReturnToken);

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'OUT_SCAN', outpassCode: op.outpassCode }, 'EXIT', now);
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
      op.exitTokenEnc = null; // Consume & destroy OUT-SCAN QR permanently
      op.returnTokenHash = returnTokenHash;
      op.returnTokenEnc = returnTokenEnc; // Issue separate IN-SCAN QR
      op.returnTokenUsedAt = null;

      const verification = {
        id: demoStore.makeId('opver'),
        outpassRequestId: op.id,
        studentProfileId: op.studentProfileId,
        securityGuardProfileId: gp?.id || null,
        verifiedByUserId: guardUserId,
        verificationType: 'EXIT' as const,
        verificationStatus: 'VALID' as const,
        notes,
        verifiedAt: now.toISOString(),
        createdAt: now.toISOString(),
      };
      demoStore.outpassVerifications.unshift(verification);
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      return sendSuccess(
        res,
        {
          verification,
          outpass: { ...(await formatOutpassForClient(op, false)), student: sp ? demoStore.hydrateStudent(sp) : null },
          guardName: req.user!.fullName,
          guardId: gp?.guardId || 'GRD-MAIN-01',
          gateLocation: gp?.gateLocation || 'Main Campus Gate',
          inScanIssued: true,
        },
        {
          statusCode: 201,
          message: 'Student exit verified! OUT-SCAN QR invalidated and IN-SCAN QR generated for return.',
        }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({
        where: { id },
        include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
      });
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'OUT_SCAN', outpassCode: op.outpassCode }, 'EXIT', now);
      if (!evaluation.valid) {
        if (evaluation.verificationStatus === 'ALREADY_EXITED') throw new ConflictError(evaluation.message);
        throw new AppError(evaluation.message, 400);
      }

      // Atomic transition: only succeeds once while APPROVED and exitTokenUsedAt IS NULL
      const locked = await tx.outpassRequest.updateMany({
        where: { id, status: 'APPROVED', exitTokenUsedAt: null, exitedAt: null },
        data: {
          status: 'EXITED',
          exitedAt: now,
          exitVerifiedAt: now,
          exitVerifiedById: guardUserId,
          exitTokenUsedAt: now,
          exitTokenEnc: null,
          returnTokenHash,
          returnTokenEnc,
          returnTokenUsedAt: null,
        },
      });
      if (locked.count === 0) {
        throw new ConflictError('OUT-SCAN QR has already been consumed for exit.');
      }

      const gp = guardProfileId
        ? await tx.securityGuardProfile.findUnique({ where: { id: guardProfileId } })
        : null;

      const verification = await tx.outpassVerification.create({
        data: {
          outpassRequestId: id,
          studentProfileId: op.studentProfileId,
          securityGuardProfileId: gp?.id || null,
          verifiedByUserId: guardUserId,
          verificationType: 'EXIT',
          verificationStatus: 'VALID',
          notes,
          verifiedAt: now,
        },
      });

      const refreshed = await tx.outpassRequest.findUniqueOrThrow({ where: { id } });
      return {
        verification,
        outpass: { ...(await formatOutpassForClient(refreshed, false)), student: op.studentProfile },
        guardName: req.user!.fullName,
        guardId: gp?.guardId || 'GRD-MAIN-01',
        gateLocation: gp?.gateLocation || 'Main Campus Gate',
        inScanIssued: true,
      };
    });

    const exStudent = await prisma.studentProfile.findUnique({ where: { id: result.outpass.studentProfileId }, select: { userId: true } });
    if (exStudent) {
      await createNotificationsForUsers([exStudent.userId], {
        title: `Exit Verified: ${result.outpass.outpassCode}`,
        message: 'Your campus exit was confirmed. Your separate IN-SCAN QR code is now available for return.',
        category: 'OUTPASS',
        linkPath: '/student/outpass',
      });
    }
    return sendSuccess(res, result, {
      statusCode: 201,
      message: 'Student exit verified! OUT-SCAN QR invalidated and IN-SCAN QR generated for return.',
    });
  })
);

// POST /api/outpasses/:id/verify-return — Security Guard confirms return & INVALIDATES IN-SCAN QR!
router.post(
  '/:id/verify-return',
  requireRoles('SECURITY_GUARD'),
  validateBody(confirmGateSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const now = new Date();
    const guardUserId = req.user!.id;
    const guardProfileId = req.user!.securityGuardProfileId;
    const notes = req.body.notes || 'IN-SCAN verified — student returned to campus.';

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'IN_SCAN', outpassCode: op.outpassCode }, 'RETURN', now);
      if (!evaluation.valid) {
        if (evaluation.verificationStatus === 'ALREADY_RETURNED') throw new ConflictError(evaluation.message);
        throw new AppError(evaluation.message, 400);
      }

      const gp = demoStore.securityGuardProfiles.find((g) => g.id === guardProfileId || g.userId === guardUserId);
      op.status = 'RETURNED';
      op.returnedAt = now.toISOString();
      op.actualReturnAt = now.toISOString();
      op.returnVerifiedAt = now.toISOString();
      op.returnVerifiedById = guardUserId;
      op.returnTokenUsedAt = now.toISOString();
      op.returnTokenEnc = null; // Consume & destroy IN-SCAN QR permanently

      const verification = {
        id: demoStore.makeId('opver'),
        outpassRequestId: op.id,
        studentProfileId: op.studentProfileId,
        securityGuardProfileId: gp?.id || null,
        verifiedByUserId: guardUserId,
        verificationType: 'RETURN' as const,
        verificationStatus: 'VALID' as const,
        notes,
        verifiedAt: now.toISOString(),
        createdAt: now.toISOString(),
      };
      demoStore.outpassVerifications.unshift(verification);
      const sp = demoStore.studentProfiles.find((s) => s.id === op.studentProfileId);
      return sendSuccess(
        res,
        {
          verification,
          outpass: { ...(await formatOutpassForClient(op, false)), student: sp ? demoStore.hydrateStudent(sp) : null },
          guardName: req.user!.fullName,
          guardId: gp?.guardId || 'GRD-MAIN-01',
          gateLocation: gp?.gateLocation || 'Main Campus Gate',
        },
        { statusCode: 201, message: 'Student return verified! IN-SCAN QR invalidated. Status: Returned to Campus.' }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const op = await tx.outpassRequest.findUnique({
        where: { id },
        include: { studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } } },
      });
      if (!op) throw new NotFoundError('Outpass not found.');
      const evaluation = evaluateTwoStageScan(op, { kind: 'IN_SCAN', outpassCode: op.outpassCode }, 'RETURN', now);
      if (!evaluation.valid) {
        if (evaluation.verificationStatus === 'ALREADY_RETURNED') throw new ConflictError(evaluation.message);
        throw new AppError(evaluation.message, 400);
      }

      // Atomic transition: only succeeds once while EXITED and returnTokenUsedAt IS NULL
      const locked = await tx.outpassRequest.updateMany({
        where: { id, status: 'EXITED', returnTokenUsedAt: null, returnedAt: null },
        data: {
          status: 'RETURNED',
          returnedAt: now,
          actualReturnAt: now,
          returnVerifiedAt: now,
          returnVerifiedById: guardUserId,
          returnTokenUsedAt: now,
          returnTokenEnc: null,
        },
      });
      if (locked.count === 0) {
        throw new ConflictError('IN-SCAN QR has already been consumed or exit was not recorded.');
      }

      const gp = guardProfileId
        ? await tx.securityGuardProfile.findUnique({ where: { id: guardProfileId } })
        : null;

      const verification = await tx.outpassVerification.create({
        data: {
          outpassRequestId: id,
          studentProfileId: op.studentProfileId,
          securityGuardProfileId: gp?.id || null,
          verifiedByUserId: guardUserId,
          verificationType: 'RETURN',
          verificationStatus: 'VALID',
          notes,
          verifiedAt: now,
        },
      });

      const refreshed = await tx.outpassRequest.findUniqueOrThrow({ where: { id } });
      return {
        verification,
        outpass: { ...(await formatOutpassForClient(refreshed, false)), student: op.studentProfile },
        guardName: req.user!.fullName,
        guardId: gp?.guardId || 'GRD-MAIN-01',
        gateLocation: gp?.gateLocation || 'Main Campus Gate',
      };
    });

    const rtStudent = await prisma.studentProfile.findUnique({ where: { id: result.outpass.studentProfileId }, select: { userId: true } });
    if (rtStudent) {
      await createNotificationsForUsers([rtStudent.userId], {
        title: `Return Verified: ${result.outpass.outpassCode}`,
        message: 'Welcome back! Your campus return has been recorded and the pass is now complete.',
        category: 'OUTPASS',
        linkPath: '/student/outpass',
      });
    }
    return sendSuccess(res, result, {
      statusCode: 201,
      message: 'Student return verified! IN-SCAN QR invalidated. Status: Returned to Campus.',
    });
  })
);

// DELETE /api/outpasses/:id — Safe soft-delete / archival preserving approval & gate verification audit trail
router.delete(
  '/:id',
  requireRoles('STUDENT', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const reason = String(req.body?.reason || req.query?.reason || 'Archived by user').trim();
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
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
        },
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
