import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { generateCode, sendSuccess } from '../../utils/apiResponse';
import { AppError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { createNotificationsForRoles, createNotificationsForUsers } from '../notifications/notifications.service';

const router = Router();

const CATEGORIES = [
  'HOSTEL',
  'CLASSROOM',
  'LABORATORY',
  'INFRASTRUCTURE',
  'ELECTRICAL',
  'WATER_SANITATION',
  'TRANSPORT',
  'INTERNET_NETWORK',
  'OTHER',
] as const;

const STATUSES = ['SUBMITTED', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'] as const;

const createComplaintSchema = z.object({
  studentProfileId: z.string().min(1).optional(),
  title: z.string().min(4).max(160),
  description: z.string().min(10).max(1500),
  category: z.enum(CATEGORIES),
  location: z.string().min(2).max(200),
  attachment: z
    .object({
      fileName: z.string(),
      fileUrl: z.string(),
      mimeType: z.string().optional(),
      sizeBytes: z.number().optional(),
    })
    .optional(),
});

const assignSchema = z.object({
  departmentId: z.string().min(1),
  assignedTo: z.string().optional(),
  remarks: z.string().optional(),
  actorName: z.string().optional(),
});

const statusSchema = z.object({
  status: z.enum(STATUSES),
  message: z.string().min(3).max(500).optional(),
  rejectionReason: z.string().max(400).optional(),
  resolutionNotes: z.string().max(400).optional(),
  actorName: z.string().optional(),
  actorRole: z.string().optional(),
});

const updateRemarkSchema = z.object({
  message: z.string().min(3).max(500),
  actorName: z.string().optional(),
  actorRole: z.string().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const studentProfileId =
      req.user?.role === 'STUDENT'
        ? req.user.studentProfileId || ''
        : String(req.query.studentProfileId || '').trim();
    // Wardens are strictly restricted to HOSTEL complaints only (enforced on backend)
    const isWarden = req.user?.role === 'WARDEN';
    const category = isWarden ? 'HOSTEL' : String(req.query.category || '').trim();
    const status = String(req.query.status || '').trim();
    const departmentId = String(req.query.departmentId || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.complaints.map((c) => {
        const sp = demoStore.studentProfiles.find((s) => s.id === c.studentProfileId);
        const dept = c.assignedDepartmentId
          ? demoStore.departments.find((d) => d.id === c.assignedDepartmentId)
          : null;
        return {
          ...c,
          student: sp ? demoStore.hydrateStudent(sp) : null,
          assignedDepartment: dept || null,
        };
      });
      if (studentProfileId) items = items.filter((c) => c.studentProfileId === studentProfileId);
      if (category) items = items.filter((c) => c.category === category);
      if (status) items = items.filter((c) => c.status === status);
      if (departmentId) items = items.filter((c) => c.assignedDepartmentId === departmentId);
      if (search) {
        items = items.filter(
          (c) =>
            c.complaintCode.toLowerCase().includes(search) ||
            c.title.toLowerCase().includes(search) ||
            c.location.toLowerCase().includes(search)
        );
      }
      return sendSuccess(
        res,
        items.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
      );
    }

    const items = await prisma.complaint.findMany({
      where: {
        ...(studentProfileId ? { studentProfileId } : {}),
        ...(category ? { category: category as any } : {}),
        ...(status ? { status: status as any } : {}),
        ...(departmentId ? { assignments: { some: { departmentId } } } : {}),
        ...(search
          ? {
              OR: [
                { complaintCode: { contains: search, mode: 'insensitive' } },
                { title: { contains: search, mode: 'insensitive' } },
                { location: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        studentProfile: { include: { user: { select: { fullName: true, email: true } }, department: true } },
        assignments: { include: { department: true }, orderBy: { assignedAt: 'desc' }, take: 1 },
        updates: { orderBy: { createdAt: 'asc' } },
        attachments: true,
      },
      orderBy: { submittedAt: 'desc' },
    });

    return sendSuccess(
      res,
      items.map((c) => ({
        ...c,
        student: c.studentProfile,
        assignedDepartment: c.assignments[0]?.department || null,
        assignedDepartmentId: c.assignments[0]?.departmentId || null,
      }))
    );
  })
);

router.post(
  '/',
  requireRoles('STUDENT', 'ADMIN'),
  validateBody(createComplaintSchema),
  asyncHandler(async (req, res) => {
    const { title, description, category, location, attachment } = req.body;
    const studentProfileId =
      req.user?.role === 'STUDENT'
        ? req.user.studentProfileId
        : req.body.studentProfileId;
    if (!studentProfileId) {
      throw new AppError('Student profile is required.', 400);
    }
    const complaintCode = generateCode('CMP');
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === studentProfileId);
      if (!sp) throw new NotFoundError('Student profile not found.');
      const student = demoStore.hydrateStudent(sp);
      const item = {
        id: demoStore.makeId('cmp'),
        complaintCode,
        studentProfileId,
        title,
        description,
        category,
        location,
        status: 'SUBMITTED',
        rejectionReason: null,
        resolutionNotes: null,
        assignedDepartmentId: category === 'HOSTEL' ? 'dept-hostel' : null,
        submittedAt: now.toISOString(),
        resolvedAt: null,
        attachments: attachment ? [{ id: demoStore.makeId('att'), ...attachment }] : [],
        updates: [
          {
            id: demoStore.makeId('cu'),
            actorName: student.user?.fullName || 'Student',
            actorRole: 'STUDENT',
            status: 'SUBMITTED',
            message: 'Complaint registered and awaiting review.',
            createdAt: now.toISOString(),
          },
        ],
      };
      demoStore.complaints.unshift(item);
      return sendSuccess(res, { ...item, student }, {
        statusCode: 201,
        message: `Complaint ${complaintCode} submitted successfully.`,
      });
    }

    const sp = await prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: { user: true },
    });
    if (!sp) throw new NotFoundError('Student profile not found.');

    const created = await prisma.complaint.create({
      data: {
        complaintCode,
        studentProfileId,
        title,
        description,
        category,
        location,
        status: 'SUBMITTED',
        ...(attachment ? { attachments: { create: [attachment] } } : {}),
        updates: {
          create: [
            {
              actorUserId: sp.userId,
              actorName: sp.user.fullName,
              actorRole: 'STUDENT',
              status: 'SUBMITTED',
              message: 'Complaint registered and awaiting review.',
            },
          ],
        },
      },
      include: {
        updates: true,
        attachments: true,
        studentProfile: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
          },
        },
      },
    });

    await createNotificationsForRoles(
      category === 'HOSTEL' ? ['ADMIN', 'WARDEN'] : ['ADMIN'],
      {
        title: `New Complaint: ${complaintCode}`,
        message: `${title} (${location})`,
        category: 'COMPLAINT',
        module: 'complaints',
      }
    );

    return sendSuccess(res, { ...created, student: created.studentProfile }, {
      statusCode: 201,
      message: `Complaint ${complaintCode} submitted successfully.`,
    });
  })
);

router.post(
  '/:id/assign',
  requireRoles('ADMIN'),
  validateBody(assignSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { departmentId, assignedTo, remarks, actorName } = req.body;
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const c = demoStore.complaints.find((x) => x.id === id);
      if (!c) throw new NotFoundError('Complaint not found.');
      const dept = demoStore.departments.find((d) => d.id === departmentId);
      if (!dept) throw new NotFoundError('Department not found.');
      c.assignedDepartmentId = departmentId;
      if (['SUBMITTED', 'PENDING'].includes(c.status)) c.status = 'ASSIGNED';
      c.updates.push({
        id: demoStore.makeId('cu'),
        actorName: req.user?.fullName || actorName || 'Administrator',
        actorRole: req.user?.role || 'ADMIN',
        status: c.status,
        message: remarks || `Assigned to ${dept.name}${assignedTo ? ` (${assignedTo})` : ''}.`,
        createdAt: now.toISOString(),
      });
      return sendSuccess(res, { ...c, assignedDepartment: dept }, { message: `Assigned to ${dept.name}.` });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.complaint.findUnique({ where: { id } });
      if (!c) throw new NotFoundError('Complaint not found.');
      const dept = await tx.department.findUnique({ where: { id: departmentId } });
      if (!dept) throw new NotFoundError('Department not found.');

      await tx.complaintAssignment.create({ data: { complaintId: id, departmentId, assignedTo } });
      const nextStatus = ['SUBMITTED', 'PENDING'].includes(c.status) ? 'ASSIGNED' : c.status;
      await tx.complaintUpdate.create({
        data: {
          complaintId: id,
          actorName: actorName || 'Administrator',
          actorRole: 'ADMIN',
          status: nextStatus,
          message: remarks || `Assigned to ${dept.name}${assignedTo ? ` (${assignedTo})` : ''}.`,
        },
      });
      return tx.complaint.update({
        where: { id },
        data: { status: nextStatus },
        include: { updates: { orderBy: { createdAt: 'asc' } }, assignments: { include: { department: true } } },
      });
    });

    return sendSuccess(res, updated, { message: 'Complaint assigned successfully.' });
  })
);

router.patch(
  '/:id/status',
  requireRoles('ADMIN', 'WARDEN'),
  validateBody(statusSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, message, rejectionReason, resolutionNotes, actorName, actorRole } = req.body;
    if (status === 'REJECTED' && (!rejectionReason || rejectionReason.trim().length < 5)) {
      throw new AppError('A rejection explanation (at least 5 characters) is required.', 400);
    }

    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const c = demoStore.complaints.find((x) => x.id === id);
      if (!c) throw new NotFoundError('Complaint not found.');
      if (req.user?.role === 'WARDEN' && c.category !== 'HOSTEL') {
        throw new ForbiddenError('Wardens can only manage hostel complaints.');
      }
      c.status = status;
      if (rejectionReason) c.rejectionReason = rejectionReason;
      if (resolutionNotes) c.resolutionNotes = resolutionNotes;
      if (status === 'RESOLVED') c.resolvedAt = now.toISOString();
      c.updates.push({
        id: demoStore.makeId('cu'),
        actorName: req.user?.fullName || actorName || 'Staff',
        actorRole: req.user?.role || actorRole || 'ADMIN',
        status,
        message: message || rejectionReason || resolutionNotes || `Status updated to ${status}.`,
        createdAt: now.toISOString(),
      });
      return sendSuccess(res, c, { message: `Complaint status updated to ${status}.` });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.complaint.findUnique({ where: { id } });
      if (!c) throw new NotFoundError('Complaint not found.');
      if (req.user?.role === 'WARDEN' && c.category !== 'HOSTEL') {
        throw new ForbiddenError('Wardens can only manage hostel complaints.');
      }
      await tx.complaintUpdate.create({
        data: {
          complaintId: id,
          actorUserId: req.user?.id || null,
          actorName: req.user?.fullName || actorName || 'Staff',
          actorRole: req.user?.role || actorRole || 'ADMIN',
          status,
          message: message || rejectionReason || resolutionNotes || `Status updated to ${status}.`,
        },
      });
      return tx.complaint.update({
        where: { id },
        data: {
          status,
          ...(rejectionReason ? { rejectionReason } : {}),
          ...(resolutionNotes ? { resolutionNotes } : {}),
          ...(status === 'RESOLVED' ? { resolvedAt: now } : {}),
        },
        include: { updates: { orderBy: { createdAt: 'asc' } } },
      });
    });

    const cmpStu = await prisma.studentProfile.findUnique({ where: { id: updated.studentProfileId }, select: { userId: true } });
    if (cmpStu) {
      await createNotificationsForUsers([cmpStu.userId], {
        title: `Complaint Update: ${updated.complaintCode}`,
        message: `Status changed to ${status}. ${message || resolutionNotes || rejectionReason || ''}`.trim(),
        category: 'COMPLAINT',
        linkPath: '/student/complaints',
      });
    }

    return sendSuccess(res, updated, { message: `Complaint status updated to ${status}.` });
  })
);

router.post(
  '/:id/updates',
  requireRoles('ADMIN', 'WARDEN', 'STUDENT'),
  validateBody(updateRemarkSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { message, actorName, actorRole } = req.body;
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const c = demoStore.complaints.find((x) => x.id === id);
      if (!c) throw new NotFoundError('Complaint not found.');
      if (req.user?.role === 'WARDEN' && c.category !== 'HOSTEL') {
        throw new ForbiddenError('Wardens can only respond to hostel complaints.');
      }
      if (req.user?.role === 'STUDENT' && c.studentProfileId !== req.user.studentProfileId) {
        throw new ForbiddenError('You can only comment on your own complaints.');
      }
      const u = {
        id: demoStore.makeId('cu'),
        actorName: req.user?.fullName || actorName || 'Campus Staff',
        actorRole: req.user?.role || actorRole || 'ADMIN',
        status: c.status,
        message,
        createdAt: now.toISOString(),
      };
      c.updates.push(u);
      return sendSuccess(res, u, { statusCode: 201, message: 'Remark added.' });
    }

    const c = await prisma.complaint.findUnique({ where: { id } });
    if (!c) throw new NotFoundError('Complaint not found.');
    if (req.user?.role === 'WARDEN' && c.category !== 'HOSTEL') {
      throw new ForbiddenError('Wardens can only respond to hostel complaints.');
    }
    if (req.user?.role === 'STUDENT' && c.studentProfileId !== req.user.studentProfileId) {
      throw new ForbiddenError('You can only comment on your own complaints.');
    }
    const u = await prisma.complaintUpdate.create({
      data: {
        complaintId: id,
        actorUserId: req.user?.id || null,
        actorName: req.user?.fullName || actorName || 'Campus Staff',
        actorRole: req.user?.role || actorRole || 'ADMIN',
        status: c.status,
        message,
      },
    });
    return sendSuccess(res, u, { statusCode: 201, message: 'Remark added.' });
  })
);

export default router;
