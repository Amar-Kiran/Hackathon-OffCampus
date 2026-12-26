import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { ForbiddenError, NotFoundError } from '../../utils/errors';

const router = Router();

const updateGuardProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().max(30).optional(),
  gateLocation: z.string().min(2).max(120).optional(),
  shift: z.string().min(2).max(120).optional(),
});

function isSameDay(a: Date | string | null | undefined, ref: Date): boolean {
  if (!a) return false;
  const d = typeof a === 'string' ? new Date(a) : a;
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export async function queryVerifications(filters: {
  guardId?: string;
  studentId?: string;
  outpassCode?: string;
  verificationType?: string;
  verificationStatus?: string;
  date?: string;
}) {
  const { guardId, studentId, outpassCode, verificationType, verificationStatus, date } = filters;

  if (getDataMode() === 'demo-fallback') {
    let rows = demoStore.outpassVerifications.map((v) => {
      const op = demoStore.outpasses.find((o) => o.id === v.outpassRequestId);
      const sp = demoStore.studentProfiles.find((s) => s.id === (v.studentProfileId || op?.studentProfileId));
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === v.securityGuardProfileId);
      const verifier = demoStore.users.find((u) => u.id === v.verifiedByUserId);
      return {
        ...v,
        outpass: op
          ? {
              id: op.id,
              outpassCode: op.outpassCode,
              destination: op.destination,
              reason: op.reason,
              status: op.status,
              departureAt: op.departureAt,
              expectedReturnAt: op.expectedReturnAt,
              exitedAt: op.exitedAt,
              returnedAt: op.returnedAt,
            }
          : null,
        student: sp ? demoStore.hydrateStudent(sp) : null,
        guard: gp ? demoStore.hydrateGuard(gp) : null,
        verifiedByName: verifier?.fullName || 'Security Guard',
      };
    });

    if (guardId) {
      rows = rows.filter(
        (r) =>
          r.securityGuardProfileId === guardId ||
          r.guard?.guardId?.toLowerCase() === guardId.toLowerCase() ||
          r.verifiedByUserId === guardId
      );
    }
    if (studentId) {
      const q = studentId.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.student?.studentId?.toLowerCase().includes(q) ||
          r.student?.user?.fullName?.toLowerCase().includes(q)
      );
    }
    if (outpassCode) {
      const q = outpassCode.toLowerCase();
      rows = rows.filter((r) => r.outpass?.outpassCode?.toLowerCase().includes(q));
    }
    if (verificationType) {
      rows = rows.filter((r) => r.verificationType === verificationType.toUpperCase());
    }
    if (verificationStatus) {
      rows = rows.filter((r) => r.verificationStatus === verificationStatus.toUpperCase());
    }
    if (date) {
      rows = rows.filter((r) => new Date(r.verifiedAt).toISOString().slice(0, 10) === date);
    }

    return rows.sort((a, b) => new Date(b.verifiedAt).getTime() - new Date(a.verifiedAt).getTime());
  }

  let dateFilter: { gte: Date; lte: Date } | undefined;
  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(`${date}T23:59:59.999Z`);
    if (!Number.isNaN(start.getTime())) dateFilter = { gte: start, lte: end };
  }

  const rows = await prisma.outpassVerification.findMany({
    where: {
      ...(guardId
        ? {
            OR: [
              { securityGuardProfileId: guardId },
              { verifiedByUserId: guardId },
              { securityGuardProfile: { guardId: { equals: guardId, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(verificationType ? { verificationType: verificationType.toUpperCase() as any } : {}),
      ...(verificationStatus ? { verificationStatus: verificationStatus.toUpperCase() as any } : {}),
      ...(dateFilter ? { verifiedAt: dateFilter } : {}),
      ...(outpassCode
        ? { outpassRequest: { outpassCode: { contains: outpassCode, mode: 'insensitive' } } }
        : {}),
      ...(studentId
        ? {
            OR: [
              { studentProfile: { studentId: { contains: studentId, mode: 'insensitive' } } },
              { studentProfile: { user: { fullName: { contains: studentId, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    },
    include: {
      outpassRequest: true,
      studentProfile: {
        include: { user: { select: { fullName: true, email: true, avatarUrl: true } }, department: true },
      },
      securityGuardProfile: {
        include: { user: { select: { fullName: true, email: true, phone: true } } },
      },
      verifiedBy: { select: { fullName: true, email: true, role: true } },
    },
    orderBy: { verifiedAt: 'desc' },
    take: 250,
  });

  return rows.map((v) => ({
    ...v,
    outpass: v.outpassRequest,
    student: v.studentProfile,
    guard: v.securityGuardProfile,
    verifiedByName: v.verifiedBy.fullName,
  }));
}

// Security Guard Dashboard KPIs + Recent Gate Activity
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const guardProfileId = String(req.query.guardProfileId || 'grd-1').trim();
    const today = new Date();

    if (getDataMode() === 'demo-fallback') {
      const approvedToday = demoStore.outpasses.filter(
        (o) =>
          ['APPROVED', 'EXITED', 'RETURNED', 'COMPLETED'].includes(o.status) &&
          (isSameDay(o.departureAt, today) || isSameDay(o.createdAt, today))
      ).length;
      const exitedToday = demoStore.outpassVerifications.filter(
        (v) => v.verificationType === 'EXIT' && v.verificationStatus === 'VALID' && isSameDay(v.verifiedAt, today)
      ).length;
      const returnedToday = demoStore.outpassVerifications.filter(
        (v) => v.verificationType === 'RETURN' && v.verificationStatus === 'VALID' && isSameDay(v.verifiedAt, today)
      ).length;
      const awaitingVerification = demoStore.outpasses.filter(
        (o) => o.status === 'APPROVED' && !o.exitedAt && new Date(o.expectedReturnAt).getTime() >= today.getTime()
      ).length;
      const awaitingReturn = demoStore.outpasses.filter(
        (o) => o.status === 'EXITED' && !o.returnedAt
      ).length;
      const recentActivity = (await queryVerifications({})).slice(0, 8);
      const gp =
        demoStore.securityGuardProfiles.find((g) => g.id === guardProfileId) ||
        demoStore.securityGuardProfiles[0];

      return sendSuccess(res, {
        guard: gp ? demoStore.hydrateGuard(gp) : null,
        dashboardContent: demoStore.dashboardContent,
        stats: {
          approvedToday,
          exitedToday,
          returnedToday,
          awaitingVerification,
          awaitingReturn,
        },
        recentActivity,
      });
    }

    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    const [
      approvedToday,
      exitedToday,
      returnedToday,
      awaitingVerification,
      awaitingReturn,
      recentActivity,
      guard,
      dashboardContent,
    ] = await Promise.all([
      prisma.outpassRequest.count({
        where: {
          status: { in: ['APPROVED', 'EXITED', 'RETURNED', 'COMPLETED'] },
          OR: [
            { departureAt: { gte: startOfDay, lte: endOfDay } },
            { createdAt: { gte: startOfDay, lte: endOfDay } },
          ],
        },
      }),
      prisma.outpassVerification.count({
        where: {
          verificationType: 'EXIT',
          verificationStatus: 'VALID',
          verifiedAt: { gte: startOfDay, lte: endOfDay },
        },
      }),
      prisma.outpassVerification.count({
        where: {
          verificationType: 'RETURN',
          verificationStatus: 'VALID',
          verifiedAt: { gte: startOfDay, lte: endOfDay },
        },
      }),
      prisma.outpassRequest.count({
        where: {
          status: 'APPROVED',
          exitedAt: null,
          expectedReturnAt: { gte: today },
        },
      }),
      prisma.outpassRequest.count({
        where: {
          status: 'EXITED',
          returnedAt: null,
        },
      }),
      queryVerifications({}),
      prisma.securityGuardProfile.findFirst({
        where: { OR: [{ id: guardProfileId }, { userId: guardProfileId }] },
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, role: true } } },
      }),
      prisma.dashboardContent.findUnique({ where: { key: 'main' } }),
    ]);

    return sendSuccess(res, {
      guard,
      dashboardContent,
      stats: {
        approvedToday,
        exitedToday,
        returnedToday,
        awaitingVerification,
        awaitingReturn,
      },
      recentActivity: recentActivity.slice(0, 8),
    });
  })
);

// Guard verification history
router.get(
  '/verification-history',
  asyncHandler(async (req, res) => {
    const items = await queryVerifications({
      guardId: String(req.query.guardId || '').trim() || undefined,
      studentId: String(req.query.studentId || '').trim() || undefined,
      outpassCode: String(req.query.outpassCode || '').trim() || undefined,
      verificationType: String(req.query.verificationType || '').trim() || undefined,
      verificationStatus: String(req.query.verificationStatus || '').trim() || undefined,
      date: String(req.query.date || '').trim() || undefined,
    });
    return sendSuccess(res, items);
  })
);

// List guards (for Admin filter dropdowns)
router.get(
  '/guards',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, demoStore.securityGuardProfiles.map((g) => demoStore.hydrateGuard(g)));
    }
    const guards = await prisma.securityGuardProfile.findMany({
      include: { user: { select: { id: true, fullName: true, email: true, phone: true, role: true } } },
      orderBy: { guardId: 'asc' },
    });
    return sendSuccess(res, guards);
  })
);

// Read-only approved/completed outpass lookup for security guards
router.get(
  '/outpasses',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const state = String(req.query.state || '').trim().toUpperCase();

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.outpasses
        .filter((o) => ['APPROVED', 'EXITED', 'RETURNED', 'COMPLETED'].includes(o.status))
        .map((o) => {
          const sp = demoStore.studentProfiles.find((s) => s.id === o.studentProfileId);
          const approval = demoStore.outpassApprovals.find((a) => a.outpassRequestId === o.id);
          const approver = approval ? demoStore.users.find((u) => u.id === approval.approverUserId) : null;
          return {
            id: o.id,
            outpassCode: o.outpassCode,
            destination: o.destination,
            reason: o.reason,
            status: o.status,
            departureAt: o.departureAt,
            expectedReturnAt: o.expectedReturnAt,
            exitedAt: o.exitedAt,
            returnedAt: o.returnedAt,
            student: sp
              ? {
                  id: sp.id,
                  studentId: sp.studentId,
                  fullName: demoStore.users.find((u) => u.id === sp.userId)?.fullName || 'Student',
                  department: demoStore.departments.find((d) => d.id === sp.departmentId)?.name || '',
                  year: sp.year,
                }
              : null,
            approverName: approver?.fullName || 'Chief Warden',
          };
        });
      if (state === 'AWAITING_EXIT') items = items.filter((o) => o.status === 'APPROVED' && !o.exitedAt);
      if (state === 'EXITED') items = items.filter((o) => o.status === 'EXITED' && !o.returnedAt);
      if (state === 'RETURNED') items = items.filter((o) => ['RETURNED', 'COMPLETED'].includes(o.status) || Boolean(o.returnedAt));
      if (search) {
        items = items.filter(
          (o) =>
            o.outpassCode.toLowerCase().includes(search) ||
            o.student?.studentId?.toLowerCase().includes(search) ||
            o.student?.fullName?.toLowerCase().includes(search) ||
            o.destination.toLowerCase().includes(search)
        );
      }
      return sendSuccess(res, items);
    }

    const items = await prisma.outpassRequest.findMany({
      where: {
        status: { in: ['APPROVED', 'EXITED', 'RETURNED', 'COMPLETED'] },
        ...(state === 'AWAITING_EXIT' ? { status: 'APPROVED', exitedAt: null } : {}),
        ...(state === 'EXITED' ? { status: 'EXITED', returnedAt: null } : {}),
        ...(state === 'RETURNED' ? { OR: [{ status: { in: ['RETURNED', 'COMPLETED'] } }, { returnedAt: { not: null } }] } : {}),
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
          include: { user: { select: { fullName: true } }, department: { select: { name: true } } },
        },
        approvals: { include: { approver: { select: { fullName: true } } }, take: 1 },
      },
      orderBy: { departureAt: 'desc' },
      take: 100,
    });

    return sendSuccess(
      res,
      items.map((o) => ({
        id: o.id,
        outpassCode: o.outpassCode,
        destination: o.destination,
        reason: o.reason,
        status: o.status,
        departureAt: o.departureAt,
        expectedReturnAt: o.expectedReturnAt,
        exitedAt: o.exitedAt,
        returnedAt: o.returnedAt,
        student: {
          id: o.studentProfile.id,
          studentId: o.studentProfile.studentId,
          fullName: o.studentProfile.user.fullName,
          department: o.studentProfile.department.name,
          year: o.studentProfile.year,
        },
        approverName: o.approvals[0]?.approver?.fullName || 'Chief Warden',
      }))
    );
  })
);

// Guard Profile GET & PUT
router.get(
  '/profile/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === id || g.userId === id || g.guardId === id);
      if (!gp) throw new NotFoundError('Security Guard profile not found.');
      return sendSuccess(res, demoStore.hydrateGuard(gp));
    }
    const gp = await prisma.securityGuardProfile.findFirst({
      where: { OR: [{ id }, { userId: id }, { guardId: id }] },
      include: { user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } } },
    });
    if (!gp) throw new NotFoundError('Security Guard profile not found.');
    return sendSuccess(res, gp);
  })
);

router.put(
  '/profile/:id',
  validateBody(updateGuardProfileSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { fullName, phone, gateLocation, shift } = req.body;

    if (getDataMode() === 'demo-fallback') {
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === id || g.userId === id);
      if (!gp) throw new NotFoundError('Security Guard profile not found.');
      if (gateLocation !== undefined) gp.gateLocation = gateLocation;
      if (shift !== undefined) gp.shift = shift;
      const user = demoStore.users.find((u) => u.id === gp.userId);
      if (user) {
        if (fullName !== undefined) user.fullName = fullName;
        if (phone !== undefined) user.phone = phone;
      }
      return sendSuccess(res, demoStore.hydrateGuard(gp), { message: 'Security Guard profile updated.' });
    }

    const existing = await prisma.securityGuardProfile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
    });
    if (!existing) throw new NotFoundError('Security Guard profile not found.');
    if (req.user?.role === 'SECURITY_GUARD' && existing.userId !== req.user.id) {
      throw new ForbiddenError('You can only update your own Security Guard profile.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (fullName !== undefined || phone !== undefined) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(fullName !== undefined ? { fullName } : {}),
            ...(phone !== undefined ? { phone } : {}),
          },
        });
      }
      return tx.securityGuardProfile.update({
        where: { id: existing.id },
        data: {
          ...(gateLocation !== undefined ? { gateLocation } : {}),
          ...(shift !== undefined ? { shift } : {}),
        },
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } } },
      });
    });

    return sendSuccess(res, updated, { message: 'Security Guard profile updated.' });
  })
);

export default router;
