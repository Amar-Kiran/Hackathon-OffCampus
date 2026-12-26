import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { generateCode, sendSuccess } from '../../utils/apiResponse';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';
import {
  QR_VALIDITY_SECONDS,
  generateRawToken,
  getExpiryDate,
  hashToken,
  renderQrDataUrl,
} from '../../utils/qr';
import { createNotificationsForUsers } from '../notifications/notifications.service';

const router = Router();

/**
 * Reads live attendance settings from PlatformSetting so Admin updates apply immediately
 * without requiring a server restart or waiting for stale caches.
 */
async function getLiveAttendanceSettings(): Promise<{ qrValiditySeconds: number; thresholdPct: number }> {
  if (getDataMode() === 'demo-fallback') {
    const qrRaw = demoStore.platformSettings.find((s) => s.key === 'qr_validity_seconds')?.value;
    const thRaw = demoStore.platformSettings.find((s) => s.key === 'attendance_threshold_pct')?.value;
    const qrParsed = qrRaw ? Number(qrRaw) : QR_VALIDITY_SECONDS;
    const thParsed = thRaw ? Number(thRaw) : 75;
    return {
      qrValiditySeconds: Number.isFinite(qrParsed) ? Math.min(3600, Math.max(10, Math.round(qrParsed))) : QR_VALIDITY_SECONDS,
      thresholdPct: Number.isFinite(thParsed) ? Math.min(100, Math.max(1, thParsed)) : 75,
    };
  }
  const rows = await prisma.platformSetting.findMany({
    where: { key: { in: ['qr_validity_seconds', 'attendance_threshold_pct'] } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const qrParsed = Number(map.get('qr_validity_seconds') ?? QR_VALIDITY_SECONDS);
  const thParsed = Number(map.get('attendance_threshold_pct') ?? 75);
  return {
    qrValiditySeconds: Number.isFinite(qrParsed) && qrParsed >= 10 ? Math.min(3600, Math.round(qrParsed)) : QR_VALIDITY_SECONDS,
    thresholdPct: Number.isFinite(thParsed) && thParsed >= 1 ? Math.min(100, thParsed) : 75,
  };
}

/**
 * Checks overall and subject-wise attendance for one student (or all students) against
 * the configured `attendance_threshold_pct` and emits deduped DB-backed notifications.
 */
export async function checkAndNotifyLowAttendance(studentProfileId?: string): Promise<{ notified: number; thresholdPct: number }> {
  const { thresholdPct } = await getLiveAttendanceSettings();
  if (getDataMode() === 'demo-fallback') return { notified: 0, thresholdPct };

  const students = await prisma.studentProfile.findMany({
    where: studentProfileId ? { id: studentProfileId } : {},
    include: {
      user: { select: { id: true, fullName: true } },
      enrollments: { select: { sectionId: true } },
      attendanceRecords: { include: { session: { include: { subject: true } } } },
    },
  });

  let notified = 0;
  for (const sp of students) {
    const sectionIds = sp.enrollments.map((e) => e.sectionId);
    const sessions = sectionIds.length
      ? await prisma.attendanceSession.findMany({
          where: { sectionId: { in: sectionIds } },
          include: { subject: true },
        })
      : [];
    const recMap = new Map(sp.attendanceRecords.map((r) => [r.sessionId, r]));

    const perSubject = new Map<string, { code: string; name: string; total: number; present: number }>();
    for (const ses of sessions) {
      const rec = recMap.get(ses.id);
      if (!rec && ses.status === 'ACTIVE') continue;
      const cur = perSubject.get(ses.subjectId) || { code: ses.subject.code, name: ses.subject.name, total: 0, present: 0 };
      cur.total += 1;
      if (rec?.status === 'PRESENT') cur.present += 1;
      perSubject.set(ses.subjectId, cur);
    }

    const totalSessions = [...perSubject.values()].reduce((a, b) => a + b.total, 0);
    const totalPresent = [...perSubject.values()].reduce((a, b) => a + b.present, 0);
    if (totalSessions === 0) continue;

    const overallPct = Math.round((totalPresent / totalSessions) * 1000) / 10;
    const todayKey = new Date().toISOString().slice(0, 10);

    if (overallPct < thresholdPct) {
      const bucket = Math.floor(overallPct / 5) * 5;
      const dedupeKey = `lowatt:${sp.id}:OVERALL:${bucket}:${todayKey}`;
      await createNotificationsForUsers([sp.userId], {
        title: `Low Overall Attendance Warning (${overallPct}%)`,
        message: `Your overall attendance is ${overallPct}% (${totalPresent}/${totalSessions} classes), below the required ${thresholdPct}%. Please attend upcoming lectures regularly to improve your standing.`,
        category: 'ATTENDANCE',
        linkPath: '/student/attendance',
        dedupeKey,
      });
      notified += 1;
    }

    for (const sub of perSubject.values()) {
      if (sub.total === 0) continue;
      const subPct = Math.round((sub.present / sub.total) * 1000) / 10;
      if (subPct < thresholdPct) {
        const bucket = Math.floor(subPct / 5) * 5;
        const dedupeKey = `lowatt:${sp.id}:${sub.code}:${bucket}:${todayKey}`;
        await createNotificationsForUsers([sp.userId], {
          title: `Low Attendance in ${sub.code} (${subPct}%)`,
          message: `Your attendance in ${sub.name} (${sub.code}) is ${subPct}% (${sub.present}/${sub.total} lectures), below the ${thresholdPct}% requirement. Please attend upcoming ${sub.code} classes to meet eligibility.`,
          category: 'ATTENDANCE',
          linkPath: '/student/attendance',
          dedupeKey,
        });
        notified += 1;
      }
    }
  }

  return { notified, thresholdPct };
}

const createSessionSchema = z.object({
  teacherProfileId: z.string().min(1),
  subjectId: z.string().min(1),
  sectionId: z.string().min(1),
  lectureTopic: z.string().max(160).optional(),
});

const generateQrSchema = z.object({
  sessionId: z.string().min(1),
  teacherProfileId: z.string().min(1).optional(),
});

const generateIndividualQrSchema = z.object({
  sessionId: z.string().min(1),
  studentProfileId: z.string().min(1),
  teacherProfileId: z.string().min(1).optional(),
});

const verifyQrSchema = z.object({
  token: z.string().min(10, 'Invalid QR token format'),
  studentProfileId: z.string().min(1),
});

const correctAttendanceSchema = z.object({
  sessionId: z.string().min(1),
  studentProfileId: z.string().min(1),
  status: z.enum(['PRESENT', 'ABSENT']),
  reason: z.string().min(5, 'A mandatory reason (at least 5 characters) is required for corrections.'),
  actorUserId: z.string().optional(),
});

// List sessions
router.get(
  '/sessions',
  asyncHandler(async (req, res) => {
    const teacherProfileId = String(req.query.teacherProfileId || '').trim();
    const sectionId = String(req.query.sectionId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const status = String(req.query.status || '').trim();

    if (getDataMode() === 'demo-fallback') {
      let sessions = [...demoStore.attendanceSessions];
      if (teacherProfileId) sessions = sessions.filter((s) => s.teacherProfileId === teacherProfileId);
      if (sectionId) sessions = sessions.filter((s) => s.sectionId === sectionId);
      if (subjectId) sessions = sessions.filter((s) => s.subjectId === subjectId);
      if (status) sessions = sessions.filter((s) => s.status === status);

      const result = sessions
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
        .map((s) => {
          const subject = demoStore.subjects.find((x) => x.id === s.subjectId);
          const section = demoStore.sections.find((x) => x.id === s.sectionId);
          const cls = section ? demoStore.classes.find((c) => c.id === section.classId) : null;
          const teacher = demoStore.teacherProfiles.find((t) => t.id === s.teacherProfileId);
          const teacherUser = teacher ? demoStore.users.find((u) => u.id === teacher.userId) : null;
          const records = demoStore.attendanceRecords.filter((r) => r.sessionId === s.id);
          const totalEnrolled = demoStore.enrollments.filter((e) => e.sectionId === s.sectionId).length;
          return {
            ...s,
            subject,
            section: section ? { ...section, class: cls } : null,
            teacherName: teacherUser?.fullName || 'Faculty',
            presentCount: records.filter((r) => r.status === 'PRESENT').length,
            absentCount: records.filter((r) => r.status === 'ABSENT').length,
            totalEnrolled,
          };
        });
      return sendSuccess(res, result);
    }

    const sessions = await prisma.attendanceSession.findMany({
      where: {
        ...(teacherProfileId ? { teacherProfileId } : {}),
        ...(sectionId ? { sectionId } : {}),
        ...(subjectId ? { subjectId } : {}),
        ...(status === 'ACTIVE' || status === 'CLOSED' ? { status } : {}),
      },
      include: {
        subject: true,
        section: { include: { class: true, _count: { select: { enrollments: true } } } },
        teacherProfile: { include: { user: { select: { fullName: true } } } },
        records: true,
      },
      orderBy: { startedAt: 'desc' },
    });

    return sendSuccess(
      res,
      sessions.map((s) => ({
        ...s,
        teacherName: s.teacherProfile.user.fullName,
        presentCount: s.records.filter((r) => r.status === 'PRESENT').length,
        absentCount: s.records.filter((r) => r.status === 'ABSENT').length,
        totalEnrolled: s.section._count.enrollments,
      }))
    );
  })
);

// Start a new attendance session (Teacher-only operational action)
router.post(
  '/sessions',
  requireRoles('TEACHER'),
  validateBody(createSessionSchema),
  asyncHandler(async (req, res) => {
    const { teacherProfileId, subjectId, sectionId, lectureTopic } = req.body;
    const sessionCode = generateCode('ATT');

    if (getDataMode() === 'demo-fallback') {
      const subject = demoStore.subjects.find((s) => s.id === subjectId);
      const section = demoStore.sections.find((s) => s.id === sectionId);
      if (!subject || !section) throw new NotFoundError('Subject or section not found.');

      const assignment = demoStore.teacherAssignments.find(
        (a) => a.teacherProfileId === teacherProfileId && a.subjectId === subjectId && a.sectionId === sectionId
      );
      if (!assignment) {
        throw new ForbiddenError('This subject/section is not assigned to the selected faculty member.');
      }

      const now = new Date().toISOString();
      const session = {
        id: demoStore.makeId('ses'),
        sessionCode,
        teacherProfileId,
        subjectId,
        sectionId,
        lectureTopic: lectureTopic || `${subject.name} Lecture`,
        lectureDate: now,
        startedAt: now,
        closedAt: null,
        status: 'ACTIVE' as const,
      };
      demoStore.attendanceSessions.unshift(session);
      return sendSuccess(
        res,
        { ...session, subject, section },
        { statusCode: 201, message: 'Attendance session started.' }
      );
    }

    const assignment = await prisma.teacherAssignment.findFirst({
      where: { teacherProfileId, subjectId, sectionId },
    });
    if (!assignment) {
      throw new ForbiddenError('This subject/section is not assigned to the selected faculty member.');
    }

    const session = await prisma.attendanceSession.create({
      data: {
        sessionCode,
        teacherProfileId,
        subjectId,
        sectionId,
        lectureTopic: lectureTopic || undefined,
        status: 'ACTIVE',
      },
      include: { subject: true, section: { include: { class: true } } },
    });
    return sendSuccess(res, session, { statusCode: 201, message: 'Attendance session started.' });
  })
);

// Session detail with live roster (present & not-yet-marked)
router.get(
  '/sessions/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (getDataMode() === 'demo-fallback') {
      const ses = demoStore.attendanceSessions.find((s) => s.id === id);
      if (!ses) throw new NotFoundError('Attendance session not found.');
      const subject = demoStore.subjects.find((x) => x.id === ses.subjectId);
      const section = demoStore.sections.find((x) => x.id === ses.sectionId);
      const cls = section ? demoStore.classes.find((c) => c.id === section.classId) : null;
      const enrolledIds = demoStore.enrollments
        .filter((e) => e.sectionId === ses.sectionId)
        .map((e) => e.studentProfileId);
      const records = demoStore.attendanceRecords.filter((r) => r.sessionId === ses.id);
      const recordMap = new Map(records.map((r) => [r.studentProfileId, r]));

      const roster = enrolledIds
        .map((sid) => {
          const sp = demoStore.studentProfiles.find((s) => s.id === sid);
          if (!sp) return null;
          const hydrated = demoStore.hydrateStudent(sp);
          const rec = recordMap.get(sid);
          return {
            studentProfileId: sid,
            studentId: sp.studentId,
            rollNumber: sp.rollNumber,
            fullName: hydrated.user?.fullName || 'Student',
            email: hydrated.user?.email || '',
            attendanceStatus: rec ? rec.status : 'NOT_MARKED',
            source: rec?.source || null,
            markedAt: rec?.markedAt || null,
            correctionReason: rec?.correctionReason || null,
          };
        })
        .filter(Boolean);

      const audits = demoStore.attendanceAudits
        .filter((a) => a.sessionId === ses.id)
        .map((a) => ({
          ...a,
          actorName: demoStore.users.find((u) => u.id === a.actorUserId)?.fullName || 'Faculty',
        }));

      return sendSuccess(res, {
        ...ses,
        subject,
        section: section ? { ...section, class: cls } : null,
        roster,
        presentCount: roster.filter((r: any) => r.attendanceStatus === 'PRESENT').length,
        absentCount: roster.filter((r: any) => r.attendanceStatus === 'ABSENT').length,
        notMarkedCount: roster.filter((r: any) => r.attendanceStatus === 'NOT_MARKED').length,
        audits,
        serverTime: new Date().toISOString(),
      });
    }

    const session = await prisma.attendanceSession.findUnique({
      where: { id },
      include: {
        subject: true,
        section: {
          include: {
            class: true,
            enrollments: {
              include: {
                studentProfile: {
                  include: { user: { select: { fullName: true, email: true } } },
                },
              },
            },
          },
        },
        records: true,
        audits: {
          include: { actorUser: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!session) throw new NotFoundError('Attendance session not found.');

    const recordMap = new Map(session.records.map((r) => [r.studentProfileId, r]));
    const roster = session.section.enrollments.map((en) => {
      const rec = recordMap.get(en.studentProfileId);
      return {
        studentProfileId: en.studentProfileId,
        studentId: en.studentProfile.studentId,
        rollNumber: en.studentProfile.rollNumber,
        fullName: en.studentProfile.user.fullName,
        email: en.studentProfile.user.email,
        attendanceStatus: rec ? rec.status : 'NOT_MARKED',
        source: rec?.source || null,
        markedAt: rec?.markedAt || null,
        correctionReason: rec?.correctionReason || null,
      };
    });

    return sendSuccess(res, {
      ...session,
      roster,
      presentCount: roster.filter((r) => r.attendanceStatus === 'PRESENT').length,
      absentCount: roster.filter((r) => r.attendanceStatus === 'ABSENT').length,
      notMarkedCount: roster.filter((r) => r.attendanceStatus === 'NOT_MARKED').length,
      audits: session.audits.map((a) => ({ ...a, actorName: a.actorUser.fullName })),
      serverTime: new Date().toISOString(),
    });
  })
);

// Close session (Teacher-only operational action) — invalidates all unused active QR tokens
router.post(
  '/sessions/:id/close',
  requireRoles('TEACHER'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const now = new Date();
    if (getDataMode() === 'demo-fallback') {
      const ses = demoStore.attendanceSessions.find((s) => s.id === id);
      if (!ses) throw new NotFoundError('Attendance session not found.');
      ses.status = 'CLOSED';
      ses.closedAt = now.toISOString();
      demoStore.attendanceTokens
        .filter((t) => t.sessionId === id && !t.isUsed)
        .forEach((t) => {
          t.isUsed = true;
          t.usedAt = now;
        });
      return sendSuccess(res, ses, { message: 'Attendance session closed and active QR codes invalidated.' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const ses = await tx.attendanceSession.update({
        where: { id },
        data: { status: 'CLOSED', closedAt: now },
      });
      await tx.attendanceQRToken.updateMany({
        where: { sessionId: id, isUsed: false },
        data: { isUsed: true, usedAt: now },
      });
      return ses;
    });
    void (async () => {
      try {
        const enrolled = await prisma.studentEnrollment.findMany({
          where: { sectionId: updated.sectionId },
          select: { studentProfileId: true },
        });
        for (const en of enrolled) {
          await checkAndNotifyLowAttendance(en.studentProfileId);
        }
      } catch {
        // non-fatal
      }
    })();
    return sendSuccess(res, updated, { message: 'Attendance session closed and active QR codes invalidated.' });
  })
);

// Generate configurable classroom QR token (reads live `qr_validity_seconds` from PlatformSetting)
router.post(
  '/qr/generate',
  requireRoles('TEACHER'),
  validateBody(generateQrSchema),
  asyncHandler(async (req, res) => {
    const { sessionId, teacherProfileId } = req.body;
    const { qrValiditySeconds } = await getLiveAttendanceSettings();
    const rawToken = generateRawToken('cls');
    const tokenHash = hashToken(rawToken);
    const expiresAt = getExpiryDate(qrValiditySeconds);
    const qrPayload = JSON.stringify({
      v: 1,
      kind: 'CLASSROOM',
      sessionId,
      token: rawToken,
    });
    const qrDataUrl = await renderQrDataUrl(qrPayload);

    if (getDataMode() === 'demo-fallback') {
      const ses = demoStore.attendanceSessions.find((s) => s.id === sessionId);
      if (!ses) throw new NotFoundError('Attendance session not found.');
      if (ses.status !== 'ACTIVE') throw new AppError('Cannot generate QR for a closed session.', 400);

      demoStore.attendanceTokens.push({
        id: demoStore.makeId('tok'),
        tokenHash,
        type: 'CLASSROOM',
        sessionId,
        issuedById: teacherProfileId || ses.teacherProfileId,
        targetStudentId: null,
        expiresAt,
        isUsed: false,
        usedAt: null,
        createdAt: new Date(),
      });

      return sendSuccess(res, {
        token: rawToken,
        qrPayload,
        qrDataUrl,
        type: 'CLASSROOM',
        sessionId,
        sessionCode: ses.sessionCode,
        expiresAt: expiresAt.toISOString(),
        serverTime: new Date().toISOString(),
        validitySeconds: qrValiditySeconds,
      });
    }

    const ses = await prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    if (!ses) throw new NotFoundError('Attendance session not found.');
    if (ses.status !== 'ACTIVE') throw new AppError('Cannot generate QR for a closed session.', 400);

    await prisma.$transaction([
      prisma.attendanceSession.update({
        where: { id: sessionId },
        data: { qrValiditySeconds },
      }),
      prisma.attendanceQRToken.create({
        data: {
          tokenHash,
          type: 'CLASSROOM',
          sessionId,
          issuedById: teacherProfileId || ses.teacherProfileId,
          expiresAt,
        },
      }),
    ]);

    return sendSuccess(res, {
      token: rawToken,
      qrPayload,
      qrDataUrl,
      type: 'CLASSROOM',
      sessionId,
      sessionCode: ses.sessionCode,
      expiresAt: expiresAt.toISOString(),
      serverTime: new Date().toISOString(),
      validitySeconds: qrValiditySeconds,
    });
  })
);

// Verify classroom QR token (server-time expiry + enrollment + duplicate prevention)
router.post(
  '/qr/verify',
  requireRoles('STUDENT'),
  validateBody(verifyQrSchema),
  asyncHandler(async (req, res) => {
    let rawToken = String(req.body.token).trim();
    const studentProfileId = req.user?.studentProfileId || req.body.studentProfileId;
    if (!studentProfileId) throw new ForbiddenError('Student profile not linked to your account.');

    // Support both raw token string and JSON QR payload
    if (rawToken.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawToken);
        if (parsed.token) rawToken = String(parsed.token);
      } catch {
        throw new AppError('Invalid QR payload format.', 400);
      }
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const tokenRow = demoStore.attendanceTokens.find((t) => t.tokenHash === tokenHash);
      if (!tokenRow) throw new AppError('Invalid or unrecognized QR token.', 400);
      if (tokenRow.type !== 'CLASSROOM') {
        throw new AppError('This is an individual student QR code. Use individual verification.', 400);
      }
      if (now.getTime() > new Date(tokenRow.expiresAt).getTime()) {
        throw new AppError('This QR code has expired. Ask faculty to generate a fresh QR code.', 400);
      }
      const ses = demoStore.attendanceSessions.find((s) => s.id === tokenRow.sessionId);
      if (!ses || ses.status !== 'ACTIVE') {
        throw new AppError('Attendance session is no longer active.', 400);
      }
      const student = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      if (!student) throw new NotFoundError('Student profile not found.');

      const enrolled = demoStore.enrollments.some(
        (e) => e.studentProfileId === studentProfileId && e.sectionId === ses.sectionId
      );
      if (!enrolled) {
        throw new ForbiddenError('You are not enrolled in the class/section for this attendance session.');
      }

      const duplicate = demoStore.attendanceRecords.find(
        (r) => r.sessionId === ses.id && r.studentProfileId === studentProfileId
      );
      if (duplicate) {
        throw new ConflictError('Duplicate submission rejected: Attendance already marked for this session.');
      }

      const record = {
        id: demoStore.makeId('ar'),
        sessionId: ses.id,
        studentProfileId,
        status: 'PRESENT' as const,
        source: 'REGULAR_QR' as const,
        markedAt: now.toISOString(),
        correctionReason: null,
      };
      demoStore.attendanceRecords.push(record);
      const subject = demoStore.subjects.find((x) => x.id === ses.subjectId);
      return sendSuccess(
        res,
        { record, sessionCode: ses.sessionCode, subjectName: subject?.name },
        { statusCode: 201, message: 'Attendance verified and marked via Regular QR!' }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const tokenRow = await tx.attendanceQRToken.findUnique({
        where: { tokenHash },
        include: { session: { include: { subject: true } } },
      });
      if (!tokenRow) throw new AppError('Invalid or unrecognized QR token.', 400);
      if (tokenRow.type !== 'CLASSROOM') {
        throw new AppError('This is an individual student QR code. Use individual verification.', 400);
      }
      if (now.getTime() > tokenRow.expiresAt.getTime()) {
        throw new AppError('This QR code has expired. Ask faculty to generate a fresh QR code.', 400);
      }
      if (tokenRow.session.status !== 'ACTIVE') {
        throw new AppError('Attendance session is no longer active.', 400);
      }
      const enrolled = await tx.studentEnrollment.findFirst({
        where: { studentProfileId, sectionId: tokenRow.session.sectionId },
      });
      if (!enrolled) {
        throw new ForbiddenError('You are not enrolled in the class/section for this attendance session.');
      }
      const existing = await tx.attendanceRecord.findUnique({
        where: { sessionId_studentProfileId: { sessionId: tokenRow.sessionId, studentProfileId } },
      });
      if (existing) {
        throw new ConflictError('Duplicate submission rejected: Attendance already marked for this session.');
      }
      const record = await tx.attendanceRecord.create({
        data: {
          sessionId: tokenRow.sessionId,
          studentProfileId,
          status: 'PRESENT',
          source: 'REGULAR_QR',
        },
      });
      return { record, sessionCode: tokenRow.session.sessionCode, subjectName: tokenRow.session.subject.name };
    });

    return sendSuccess(res, result, {
      statusCode: 201,
      message: 'Attendance verified and marked via Regular QR!',
    });
  })
);

// Generate faculty-assisted individual QR (reads live `qr_validity_seconds` from PlatformSetting)
router.post(
  '/individual-qr/generate',
  requireRoles('TEACHER'),
  validateBody(generateIndividualQrSchema),
  asyncHandler(async (req, res) => {
    const { sessionId, studentProfileId, teacherProfileId } = req.body;
    const { qrValiditySeconds } = await getLiveAttendanceSettings();
    const rawToken = generateRawToken('ind');
    const tokenHash = hashToken(rawToken);
    const expiresAt = getExpiryDate(qrValiditySeconds);
    const qrPayload = JSON.stringify({
      v: 1,
      kind: 'INDIVIDUAL',
      sessionId,
      studentProfileId,
      token: rawToken,
    });
    const qrDataUrl = await renderQrDataUrl(qrPayload);

    if (getDataMode() === 'demo-fallback') {
      const ses = demoStore.attendanceSessions.find((s) => s.id === sessionId);
      if (!ses) throw new NotFoundError('Attendance session not found.');
      if (ses.status !== 'ACTIVE') {
        throw new AppError('Individual QR codes can only be generated during an active session.', 400);
      }
      const sp = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      if (!sp) throw new NotFoundError('Student not found.');
      const enrolled = demoStore.enrollments.some(
        (e) => e.studentProfileId === studentProfileId && e.sectionId === ses.sectionId
      );
      if (!enrolled) {
        throw new ForbiddenError('Student does not belong to this session section.');
      }
      const existing = demoStore.attendanceRecords.find(
        (r) => r.sessionId === sessionId && r.studentProfileId === studentProfileId && r.status === 'PRESENT'
      );
      if (existing) {
        throw new ConflictError('Student has already been marked present in this session.');
      }

      demoStore.attendanceTokens.push({
        id: demoStore.makeId('tok'),
        tokenHash,
        type: 'INDIVIDUAL',
        sessionId,
        issuedById: teacherProfileId || ses.teacherProfileId,
        targetStudentId: studentProfileId,
        expiresAt,
        isUsed: false,
        usedAt: null,
        createdAt: new Date(),
      });

      const student = demoStore.hydrateStudent(sp);
      return sendSuccess(res, {
        token: rawToken,
        qrPayload,
        qrDataUrl,
        type: 'INDIVIDUAL',
        sessionId,
        sessionCode: ses.sessionCode,
        targetStudent: {
          id: sp.id,
          studentId: sp.studentId,
          fullName: student.user?.fullName,
        },
        expiresAt: expiresAt.toISOString(),
        serverTime: new Date().toISOString(),
        validitySeconds: qrValiditySeconds,
      });
    }

    const ses = await prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    if (!ses) throw new NotFoundError('Attendance session not found.');
    if (ses.status !== 'ACTIVE') {
      throw new AppError('Individual QR codes can only be generated during an active session.', 400);
    }
    const enrolled = await prisma.studentEnrollment.findFirst({
      where: { studentProfileId, sectionId: ses.sectionId },
      include: { studentProfile: { include: { user: true } } },
    });
    if (!enrolled) throw new ForbiddenError('Student does not belong to this session section.');

    const already = await prisma.attendanceRecord.findUnique({
      where: { sessionId_studentProfileId: { sessionId, studentProfileId } },
    });
    if (already && already.status === 'PRESENT') {
      throw new ConflictError('Student has already been marked present in this session.');
    }

    await prisma.attendanceQRToken.create({
      data: {
        tokenHash,
        type: 'INDIVIDUAL',
        sessionId,
        issuedById: teacherProfileId || ses.teacherProfileId,
        targetStudentId: studentProfileId,
        expiresAt,
      },
    });

    return sendSuccess(res, {
      token: rawToken,
      qrPayload,
      qrDataUrl,
      type: 'INDIVIDUAL',
      sessionId,
      sessionCode: ses.sessionCode,
      targetStudent: {
        id: enrolled.studentProfile.id,
        studentId: enrolled.studentProfile.studentId,
        fullName: enrolled.studentProfile.user.fullName,
      },
      expiresAt: expiresAt.toISOString(),
      serverTime: new Date().toISOString(),
      validitySeconds: qrValiditySeconds,
    });
  })
);

// Verify faculty-assisted individual QR token (student-bound, single-use, 60s)
router.post(
  '/individual-qr/verify',
  requireRoles('STUDENT'),
  validateBody(verifyQrSchema),
  asyncHandler(async (req, res) => {
    let rawToken = String(req.body.token).trim();
    const studentProfileId = req.user?.studentProfileId || req.body.studentProfileId;
    if (!studentProfileId) throw new ForbiddenError('Student profile not linked to your account.');

    if (rawToken.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawToken);
        if (parsed.token) rawToken = String(parsed.token);
      } catch {
        throw new AppError('Invalid QR payload format.', 400);
      }
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const tokenRow = demoStore.attendanceTokens.find((t) => t.tokenHash === tokenHash);
      if (!tokenRow) throw new AppError('Invalid or unrecognized individual QR token.', 400);
      if (tokenRow.type !== 'INDIVIDUAL') {
        throw new AppError('Expected an individual faculty-assisted QR token.', 400);
      }
      if (tokenRow.isUsed) {
        throw new AppError('This single-use individual QR code has already been redeemed.', 409);
      }
      if (now.getTime() > new Date(tokenRow.expiresAt).getTime()) {
        throw new AppError('This individual QR code has expired. Ask faculty to regenerate.', 400);
      }
      if (tokenRow.targetStudentId !== studentProfileId) {
        throw new ForbiddenError('This individual QR code is bound to a different student and cannot be used by you.');
      }
      const ses = demoStore.attendanceSessions.find((s) => s.id === tokenRow.sessionId);
      if (!ses || ses.status !== 'ACTIVE') {
        throw new AppError('Attendance session is no longer active.', 400);
      }
      const duplicate = demoStore.attendanceRecords.find(
        (r) => r.sessionId === ses.id && r.studentProfileId === studentProfileId
      );
      if (duplicate) {
        throw new ConflictError('Duplicate submission rejected: Attendance already recorded for this session.');
      }

      tokenRow.isUsed = true;
      tokenRow.usedAt = now;

      const record = {
        id: demoStore.makeId('ar'),
        sessionId: ses.id,
        studentProfileId,
        status: 'PRESENT' as const,
        source: 'INDIVIDUAL_QR' as const,
        markedAt: now.toISOString(),
        correctionReason: null,
      };
      demoStore.attendanceRecords.push(record);
      const subject = demoStore.subjects.find((x) => x.id === ses.subjectId);
      return sendSuccess(
        res,
        { record, sessionCode: ses.sessionCode, subjectName: subject?.name },
        { statusCode: 201, message: 'Faculty-assisted individual QR verified and attendance saved!' }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const tokenRow = await tx.attendanceQRToken.findUnique({
        where: { tokenHash },
        include: { session: { include: { subject: true } } },
      });
      if (!tokenRow) throw new AppError('Invalid or unrecognized individual QR token.', 400);
      if (tokenRow.type !== 'INDIVIDUAL') {
        throw new AppError('Expected an individual faculty-assisted QR token.', 400);
      }
      if (tokenRow.isUsed) {
        throw new ConflictError('This single-use individual QR code has already been redeemed.');
      }
      if (now.getTime() > tokenRow.expiresAt.getTime()) {
        throw new AppError('This individual QR code has expired. Ask faculty to regenerate.', 400);
      }
      if (tokenRow.targetStudentId !== studentProfileId) {
        throw new ForbiddenError('This individual QR code is bound to a different student and cannot be used by you.');
      }
      if (tokenRow.session.status !== 'ACTIVE') {
        throw new AppError('Attendance session is no longer active.', 400);
      }
      const existing = await tx.attendanceRecord.findUnique({
        where: { sessionId_studentProfileId: { sessionId: tokenRow.sessionId, studentProfileId } },
      });
      if (existing) {
        throw new ConflictError('Duplicate submission rejected: Attendance already recorded for this session.');
      }

      // Atomic conditional single-use lock
      const usedLock = await tx.attendanceQRToken.updateMany({
        where: { id: tokenRow.id, isUsed: false },
        data: { isUsed: true, usedAt: now },
      });
      if (usedLock.count === 0) {
        throw new ConflictError('This single-use individual QR code has already been redeemed.');
      }

      const record = await tx.attendanceRecord.create({
        data: {
          sessionId: tokenRow.sessionId,
          studentProfileId,
          status: 'PRESENT',
          source: 'INDIVIDUAL_QR',
        },
      });
      return { record, sessionCode: tokenRow.session.sessionCode, subjectName: tokenRow.session.subject.name };
    });

    return sendSuccess(res, result, {
      statusCode: 201,
      message: 'Faculty-assisted individual QR verified and attendance saved!',
    });
  })
);

// Faculty attendance correction with mandatory reason + audit trail
router.post(
  '/records/correct',
  requireRoles('TEACHER', 'ADMIN'),
  validateBody(correctAttendanceSchema),
  asyncHandler(async (req, res) => {
    const { sessionId, studentProfileId, status, reason, actorUserId } = req.body;

    if (getDataMode() === 'demo-fallback') {
      const ses = demoStore.attendanceSessions.find((s) => s.id === sessionId);
      if (!ses) throw new NotFoundError('Attendance session not found.');
      const existing = demoStore.attendanceRecords.find(
        (r) => r.sessionId === sessionId && r.studentProfileId === studentProfileId
      );
      const previousStatus = existing?.status || null;
      let record = existing;
      if (record) {
        record.status = status;
        record.source = 'FACULTY_CORRECTED';
        record.correctionReason = reason;
        record.markedAt = new Date().toISOString();
      } else {
        record = {
          id: demoStore.makeId('ar'),
          sessionId,
          studentProfileId,
          status,
          source: 'FACULTY_CORRECTED',
          markedAt: new Date().toISOString(),
          correctionReason: reason,
        };
        demoStore.attendanceRecords.push(record);
      }

      const teacher = demoStore.teacherProfiles.find((t) => t.id === ses.teacherProfileId);
      const audit = {
        id: demoStore.makeId('aud'),
        sessionId,
        attendanceRecordId: record.id,
        actorUserId: actorUserId || teacher?.userId || 'usr-adm-1',
        previousStatus,
        newStatus: status,
        reason,
        createdAt: new Date().toISOString(),
      };
      demoStore.attendanceAudits.unshift(audit);

      const studentProfile = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      const subject = demoStore.subjects.find((s) => s.id === ses.subjectId);
      if (studentProfile?.userId) {
        await createNotificationsForUsers([studentProfile.userId], {
          title: 'Attendance Updated',
          message: `Your attendance for ${subject?.name || ses.sessionCode} was marked ${status}. Reason: ${reason}`,
          category: 'ATTENDANCE',
          linkPath: '/student/attendance',
        });
      }

      return sendSuccess(res, { record, audit }, { message: 'Attendance corrected and audit trail recorded.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const ses = await tx.attendanceSession.findUnique({
        where: { id: sessionId },
        include: { teacherProfile: true, subject: true },
      });
      if (!ses) throw new NotFoundError('Attendance session not found.');
      const existing = await tx.attendanceRecord.findUnique({
        where: { sessionId_studentProfileId: { sessionId, studentProfileId } },
      });
      const record = await tx.attendanceRecord.upsert({
        where: { sessionId_studentProfileId: { sessionId, studentProfileId } },
        update: { status, source: 'FACULTY_CORRECTED', correctionReason: reason, markedAt: new Date() },
        create: { sessionId, studentProfileId, status, source: 'FACULTY_CORRECTED', correctionReason: reason },
      });
      const audit = await tx.attendanceCorrectionAudit.create({
        data: {
          sessionId,
          attendanceRecordId: record.id,
          actorUserId: actorUserId || ses.teacherProfile.userId,
          previousStatus: existing?.status || null,
          newStatus: status,
          reason,
        },
      });
      const student = await tx.studentProfile.findUnique({
        where: { id: studentProfileId },
        select: { userId: true },
      });
      return { record, audit, studentUserId: student?.userId, subjectName: ses.subject.name, sessionCode: ses.sessionCode };
    });

    if (result.studentUserId) {
      await createNotificationsForUsers([result.studentUserId], {
        title: 'Attendance Updated',
        message: `Your attendance for ${result.subjectName || result.sessionCode} was marked ${status}. Reason: ${reason}`,
        category: 'ATTENDANCE',
        linkPath: '/student/attendance',
      });
    }
    void checkAndNotifyLowAttendance(studentProfileId);

    return sendSuccess(res, { record: result.record, audit: result.audit }, { message: 'Attendance corrected and audit trail recorded.' });
  })
);

// Student attendance summary
router.get(
  '/student/:studentProfileId',
  asyncHandler(async (req, res) => {
    const { studentProfileId } = req.params;
    if (req.user?.role === 'STUDENT' && req.user.studentProfileId !== studentProfileId) {
      throw new ForbiddenError('You can only view your own attendance record.');
    }
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, demoStore.getStudentAttendanceSummary(studentProfileId));
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: {
        user: { select: { fullName: true, email: true } },
        department: true,
        enrollments: { include: { class: true, section: true } },
      },
    });
    if (!student) throw new NotFoundError('Student not found.');

    const sectionId = student.enrollments[0]?.sectionId;
    const [sessions, records] = await Promise.all([
      prisma.attendanceSession.findMany({
        where: { ...(sectionId ? { sectionId } : {}) },
        include: { subject: true },
        orderBy: { lectureDate: 'desc' },
      }),
      prisma.attendanceRecord.findMany({
        where: { studentProfileId },
      }),
    ]);

    const recMap = new Map(records.map((r) => [r.sessionId, r]));
    const subjectStats = new Map<string, { subjectId: string; code: string; name: string; total: number; present: number; absent: number }>();
    const history: any[] = [];

    for (const ses of sessions) {
      const rec = recMap.get(ses.id);
      if (!rec && ses.status === 'ACTIVE') continue;
      const status = rec ? rec.status : 'ABSENT';
      const entry = subjectStats.get(ses.subjectId) || {
        subjectId: ses.subjectId,
        code: ses.subject.code,
        name: ses.subject.name,
        total: 0,
        present: 0,
        absent: 0,
      };
      entry.total += 1;
      if (status === 'PRESENT') entry.present += 1;
      else entry.absent += 1;
      subjectStats.set(ses.subjectId, entry);

      history.push({
        id: rec?.id || `implicit-${ses.id}`,
        sessionId: ses.id,
        sessionCode: ses.sessionCode,
        subjectCode: ses.subject.code,
        subjectName: ses.subject.name,
        lectureTopic: ses.lectureTopic || 'Regular Lecture',
        lectureDate: ses.lectureDate,
        markedAt: rec?.markedAt || ses.closedAt || ses.lectureDate,
        status,
        source: rec?.source || 'FACULTY_CORRECTED',
        correctionReason: rec?.correctionReason || null,
      });
    }

    const { thresholdPct } = await getLiveAttendanceSettings();
    const subjects = Array.from(subjectStats.values()).map((st) => {
      const percentage = st.total > 0 ? Math.round((st.present / st.total) * 1000) / 10 : 0;
      return { ...st, percentage, shortage: percentage < thresholdPct };
    });
    const totalSessions = subjects.reduce((a, b) => a + b.total, 0);
    const totalPresent = subjects.reduce((a, b) => a + b.present, 0);
    const overallPercentage = totalSessions > 0 ? Math.round((totalPresent / totalSessions) * 1000) / 10 : 0;

    return sendSuccess(res, {
      student,
      thresholdPct,
      overallPercentage,
      totalSessions,
      totalPresent,
      totalAbsent: totalSessions - totalPresent,
      hasShortage: overallPercentage < thresholdPct || subjects.some((s) => s.shortage),
      subjects,
      history,
    });
  })
);

// Manual / admin trigger to scan & emit low-attendance notifications
router.post(
  '/check-low-attendance',
  requireRoles('ADMIN', 'TEACHER'),
  asyncHandler(async (req, res) => {
    const studentProfileId = req.body?.studentProfileId ? String(req.body.studentProfileId) : undefined;
    const result = await checkAndNotifyLowAttendance(studentProfileId);
    return sendSuccess(res, result, { message: `Low-attendance check completed (${result.notified} alert(s) checked at ${result.thresholdPct}% threshold).` });
  })
);

// All records (filterable for admin)
router.get(
  '/records',
  requireRoles('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const departmentId = String(req.query.departmentId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const source = String(req.query.source || '').trim();
    const status = String(req.query.status || '').trim();

    if (getDataMode() === 'demo-fallback') {
      let rows = demoStore.attendanceRecords.map((r) => {
        const ses = demoStore.attendanceSessions.find((s) => s.id === r.sessionId);
        const sub = ses ? demoStore.subjects.find((x) => x.id === ses.subjectId) : null;
        const sec = ses ? demoStore.sections.find((x) => x.id === ses.sectionId) : null;
        const sp = demoStore.studentProfiles.find((s) => s.id === r.studentProfileId);
        const stuUser = sp ? demoStore.users.find((u) => u.id === sp.userId) : null;
        return {
          ...r,
          sessionCode: ses?.sessionCode,
          lectureDate: ses?.lectureDate,
          subjectId: sub?.id,
          subjectCode: sub?.code,
          subjectName: sub?.name,
          sectionName: sec?.name,
          departmentId: sp?.departmentId,
          studentId: sp?.studentId,
          studentName: stuUser?.fullName || 'Student',
        };
      });
      if (departmentId) rows = rows.filter((r) => r.departmentId === departmentId);
      if (subjectId) rows = rows.filter((r) => r.subjectId === subjectId);
      if (source) rows = rows.filter((r) => r.source === source);
      if (status) rows = rows.filter((r) => r.status === status);
      return sendSuccess(
        res,
        rows.sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime())
      );
    }

    const records = await prisma.attendanceRecord.findMany({
      where: {
        ...(source ? { source: source as any } : {}),
        ...(status ? { status: status as any } : {}),
        ...(subjectId ? { session: { subjectId } } : {}),
        ...(departmentId ? { studentProfile: { departmentId } } : {}),
      },
      include: {
        session: { include: { subject: true, section: true } },
        studentProfile: { include: { user: { select: { fullName: true } } } },
      },
      orderBy: { markedAt: 'desc' },
      take: 250,
    });

    return sendSuccess(
      res,
      records.map((r) => ({
        ...r,
        sessionCode: r.session.sessionCode,
        lectureDate: r.session.lectureDate,
        subjectCode: r.session.subject.code,
        subjectName: r.session.subject.name,
        sectionName: r.session.section.name,
        studentId: r.studentProfile.studentId,
        studentName: r.studentProfile.user.fullName,
      }))
    );
  })
);

// Correction audit trail
router.get(
  '/audits',
  requireRoles('TEACHER', 'ADMIN'),
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const audits = demoStore.attendanceAudits.map((a) => {
        const ses = demoStore.attendanceSessions.find((s) => s.id === a.sessionId);
        const rec = demoStore.attendanceRecords.find((r) => r.id === a.attendanceRecordId);
        const sp = rec ? demoStore.studentProfiles.find((s) => s.id === rec.studentProfileId) : null;
        const stuUser = sp ? demoStore.users.find((u) => u.id === sp.userId) : null;
        const actor = demoStore.users.find((u) => u.id === a.actorUserId);
        const sub = ses ? demoStore.subjects.find((x) => x.id === ses.subjectId) : null;
        return {
          ...a,
          sessionCode: ses?.sessionCode,
          subjectCode: sub?.code,
          studentName: stuUser?.fullName || 'Student',
          studentId: sp?.studentId || '',
          actorName: actor?.fullName || 'Faculty',
        };
      });
      return sendSuccess(res, audits);
    }

    const audits = await prisma.attendanceCorrectionAudit.findMany({
      include: {
        actorUser: { select: { fullName: true } },
        session: { include: { subject: true } },
        attendanceRecord: {
          include: { studentProfile: { include: { user: { select: { fullName: true } } } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return sendSuccess(
      res,
      audits.map((a) => ({
        ...a,
        sessionCode: a.session.sessionCode,
        subjectCode: a.session.subject.code,
        studentName: a.attendanceRecord.studentProfile.user.fullName,
        studentId: a.attendanceRecord.studentProfile.studentId,
        actorName: a.actorUser.fullName,
      }))
    );
  })
);

// Low-attendance report
router.get(
  '/reports/low-attendance',
  requireRoles('TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const threshold = Math.min(100, Math.max(1, Number(req.query.threshold || 75)));
    if (getDataMode() === 'demo-fallback') {
      const summaries = demoStore.studentProfiles
        .map((sp) => demoStore.getStudentAttendanceSummary(sp.id))
        .filter((s) => s.totalSessions > 0 && s.overallPercentage < threshold)
        .map((s) => ({
          studentProfileId: s.student?.id,
          studentId: s.student?.studentId,
          fullName: s.student?.user?.fullName,
          department: s.student?.department?.code,
          overallPercentage: s.overallPercentage,
          totalPresent: s.totalPresent,
          totalSessions: s.totalSessions,
          shortageSubjects: s.subjects.filter((x) => x.shortage).map((x) => `${x.code} (${x.percentage}%)`),
        }));
      return sendSuccess(res, summaries);
    }

    const students = await prisma.studentProfile.findMany({
      include: {
        user: { select: { fullName: true } },
        department: true,
        attendanceRecords: true,
      },
    });
    const low = students
      .map((st) => {
        const total = st.attendanceRecords.length;
        const present = st.attendanceRecords.filter((r) => r.status === 'PRESENT').length;
        const pct = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;
        return {
          studentProfileId: st.id,
          studentId: st.studentId,
          fullName: st.user.fullName,
          department: st.department.code,
          overallPercentage: pct,
          totalPresent: present,
          totalSessions: total,
          shortageSubjects: [] as string[],
        };
      })
      .filter((s) => s.totalSessions > 0 && s.overallPercentage < threshold);
    return sendSuccess(res, low);
  })
);

export default router;
