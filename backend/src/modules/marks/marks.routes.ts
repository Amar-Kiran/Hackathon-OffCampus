import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { computeGrade, sendSuccess } from '../../utils/apiResponse';
import { AppError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { createNotificationsForUsers } from '../notifications/notifications.service';

const router = Router();

const strictNum = (label: string) =>
  z.preprocess(
    (v) => {
      if (v === '' || v === null || v === undefined) return NaN;
      if (typeof v === 'string' && v.trim() === '') return NaN;
      return Number(v);
    },
    z.number({ invalid_type_error: `${label} must be a valid number.` }).finite(`${label} must be a valid finite number.`)
  );

const bulkMarksSchema = z.object({
  teacherProfileId: z.string().optional(),
  examinationId: z.string().min(1),
  subjectId: z.string().min(1),
  entries: z
    .array(
      z.object({
        studentProfileId: z.string().min(1),
        marksObtained: strictNum('Marks obtained').refine((n) => n >= 0, {
          message: 'Marks obtained cannot be negative.',
        }),
        maxMarks: strictNum('Maximum marks')
          .refine((n) => n > 0, { message: 'Maximum marks must be greater than 0.' })
          .optional(),
        remarks: z.string().max(250).optional(),
      })
    )
    .min(1),
});

router.get(
  '/',
  requireRoles('STUDENT', 'TEACHER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const studentProfileId =
      req.user?.role === 'STUDENT'
        ? req.user.studentProfileId || ''
        : String(req.query.studentProfileId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const examinationId = String(req.query.examinationId || '').trim();

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.marks.map((m) => {
        const subject = demoStore.subjects.find((s) => s.id === m.subjectId);
        const examination = demoStore.examinations.find((e) => e.id === m.examinationId);
        const sp = demoStore.studentProfiles.find((s) => s.id === m.studentProfileId);
        const stuUser = sp ? demoStore.users.find((u) => u.id === sp.userId) : null;
        return {
          ...m,
          subject,
          examination,
          student: sp ? { id: sp.id, studentId: sp.studentId, fullName: stuUser?.fullName || 'Student' } : null,
        };
      });
      if (studentProfileId) items = items.filter((m) => m.studentProfileId === studentProfileId);
      if (subjectId) items = items.filter((m) => m.subjectId === subjectId);
      if (examinationId) items = items.filter((m) => m.examinationId === examinationId);
      return sendSuccess(res, items);
    }

    const items = await prisma.marksRecord.findMany({
      where: {
        ...(studentProfileId ? { studentProfileId } : {}),
        ...(subjectId ? { subjectId } : {}),
        ...(examinationId ? { examinationId } : {}),
      },
      include: {
        subject: true,
        examination: true,
        studentProfile: { include: { user: { select: { fullName: true } } } },
      },
      orderBy: [{ examination: { name: 'asc' } }, { subject: { code: 'asc' } }],
    });

    return sendSuccess(
      res,
      items.map((m) => ({
        ...m,
        student: {
          id: m.studentProfile.id,
          studentId: m.studentProfile.studentId,
          fullName: m.studentProfile.user.fullName,
        },
      }))
    );
  })
);

router.post(
  '/bulk',
  requireRoles('TEACHER', 'ADMIN'),
  validateBody(bulkMarksSchema),
  asyncHandler(async (req, res) => {
    const { examinationId, subjectId, entries } = req.body;
    const teacherProfileId =
      req.user?.role === 'TEACHER'
        ? req.user.teacherProfileId || undefined
        : req.body.teacherProfileId;

    // Resolve authoritative maxMarks from Examination configuration when available
    let configuredMaxMarks: number | null = null;
    if (getDataMode() === 'demo-fallback') {
      const ex = demoStore.examinations.find((x) => x.id === examinationId);
      configuredMaxMarks = ex?.maxMarks ?? null;
    } else {
      const ex = await prisma.examination.findUnique({ where: { id: examinationId }, select: { maxMarks: true } });
      if (!ex) throw new NotFoundError('Examination not found.');
      configuredMaxMarks = ex.maxMarks;
    }

    const normalizedEntries = entries.map((e: any) => {
      const maxMarks = e.maxMarks !== undefined ? Number(e.maxMarks) : Number(configuredMaxMarks);
      const marksObtained = Number(e.marksObtained);
      if (!Number.isFinite(maxMarks) || maxMarks <= 0) {
        throw new AppError('Maximum marks must be a valid positive number.', 400);
      }
      if (!Number.isFinite(marksObtained) || marksObtained < 0) {
        throw new AppError('Marks obtained must be a valid non-negative number.', 400);
      }
      if (marksObtained > maxMarks) {
        throw new AppError(`Marks obtained (${marksObtained}) cannot exceed max marks (${maxMarks}).`, 400);
      }
      return { ...e, marksObtained, maxMarks };
    });

    if (getDataMode() === 'demo-fallback') {
      const exam = demoStore.examinations.find((x) => x.id === examinationId);
      const sub = demoStore.subjects.find((x) => x.id === subjectId);
      if (!exam || !sub) throw new NotFoundError('Examination or subject not found.');

      // Enforce intended permission model: teacher can update marks only for assigned subjects
      if (req.user?.role === 'TEACHER') {
        if (!teacherProfileId) throw new ForbiddenError('Teacher profile not linked.');
        const assigned = demoStore.teacherAssignments.some(
          (a) => a.teacherProfileId === teacherProfileId && a.subjectId === subjectId
        );
        if (!assigned) {
          throw new ForbiddenError('You can only update marks for your assigned classes and subjects.');
        }
      }

      const saved = normalizedEntries.map((e: any) => {
        const grade = computeGrade((e.marksObtained / e.maxMarks) * 100);
        const existing = demoStore.marks.find(
          (m) =>
            m.examinationId === examinationId &&
            m.subjectId === subjectId &&
            m.studentProfileId === e.studentProfileId
        );
        if (existing) {
          existing.marksObtained = e.marksObtained;
          existing.maxMarks = e.maxMarks;
          existing.grade = grade;
          existing.remarks = e.remarks ?? existing.remarks;
          existing.updatedById = teacherProfileId || existing.updatedById;
          return existing;
        }
        const created = {
          id: demoStore.makeId('mrk'),
          examinationId,
          subjectId,
          studentProfileId: e.studentProfileId,
          updatedById: teacherProfileId || null,
          marksObtained: e.marksObtained,
          maxMarks: e.maxMarks,
          grade,
          remarks: e.remarks || '',
        };
        demoStore.marks.push(created);
        return created;
      });
      const targetUserIds = entries
        .map((e: any) => demoStore.studentProfiles.find((s) => s.id === e.studentProfileId)?.userId)
        .filter((id: string | undefined): id is string => Boolean(id));
      await createNotificationsForUsers(targetUserIds, {
        title: 'Marks Published / Updated',
        message: 'New examination marks have been posted to your Marks sheet.',
        category: 'MARKS',
        linkPath: '/student/marks',
      });
      return sendSuccess(res, saved, { message: `Saved marks for ${saved.length} student(s).` });
    }

    if (req.user?.role === 'TEACHER') {
      if (!teacherProfileId) throw new ForbiddenError('Teacher profile not linked.');
      const assigned = await prisma.teacherAssignment.findFirst({
        where: { teacherProfileId, subjectId },
      });
      if (!assigned) {
        throw new ForbiddenError('You can only update marks for your assigned classes and subjects.');
      }
    }

    const saved = await prisma.$transaction(
      normalizedEntries.map((e: any) => {
        const grade = computeGrade((e.marksObtained / e.maxMarks) * 100);
        return prisma.marksRecord.upsert({
          where: {
            examinationId_subjectId_studentProfileId: {
              examinationId,
              subjectId,
              studentProfileId: e.studentProfileId,
            },
          },
          update: {
            marksObtained: e.marksObtained,
            maxMarks: e.maxMarks,
            grade,
            remarks: e.remarks || null,
            updatedById: teacherProfileId || null,
          },
          create: {
            examinationId,
            subjectId,
            studentProfileId: e.studentProfileId,
            marksObtained: e.marksObtained,
            maxMarks: e.maxMarks,
            grade,
            remarks: e.remarks || null,
            updatedById: teacherProfileId || null,
          },
        });
      })
    );
    const spRows = await prisma.studentProfile.findMany({
      where: { id: { in: entries.map((e: any) => e.studentProfileId) } },
      select: { userId: true },
    });
    await createNotificationsForUsers(
      spRows.map((r) => r.userId),
      {
        title: 'Marks Published / Updated',
        message: 'New examination marks have been posted to your Marks sheet.',
        category: 'MARKS',
        linkPath: '/student/marks',
      }
    );
    return sendSuccess(res, saved, { message: `Saved marks for ${saved.length} student(s).` });
  })
);

export default router;
