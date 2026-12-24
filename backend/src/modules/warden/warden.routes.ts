import { Router } from 'express';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { sendSuccess } from '../../utils/apiResponse';

const router = Router();

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const outpasses = demoStore.outpasses
        .map((o) => ({
          ...o,
          student: demoStore.hydrateStudent(
            demoStore.studentProfiles.find((s) => s.id === o.studentProfileId) || {}
          ),
          approvals: demoStore.outpassApprovals.filter((a) => a.outpassRequestId === o.id),
        }))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const hostelComplaints = demoStore.complaints
        .filter((c) => c.category === 'HOSTEL' || c.location.toLowerCase().includes('hostel'))
        .map((c) => ({
          ...c,
          student: demoStore.hydrateStudent(
            demoStore.studentProfiles.find((s) => s.id === c.studentProfileId) || {}
          ),
        }))
        .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

      return sendSuccess(res, {
        dashboardContent: demoStore.dashboardContent,
        stats: {
          pendingOutpasses: outpasses.filter((o) => o.status === 'PENDING').length,
          approvedOutpasses: outpasses.filter((o) => o.status === 'APPROVED').length,
          rejectedOutpasses: outpasses.filter((o) => o.status === 'REJECTED').length,
          hostelComplaintsOpen: hostelComplaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length,
        },
        pendingRequests: outpasses.filter((o) => o.status === 'PENDING'),
        recentOutpasses: outpasses.slice(0, 8),
        hostelComplaints,
        announcements: demoStore.announcements
          .filter((a) => !a.targetRoles?.length || a.targetRoles.includes('WARDEN'))
          .slice(0, 5),
      });
    }

    const [outpasses, hostelComplaints, announcements, dashboardContent] = await Promise.all([
      prisma.outpassRequest.findMany({
        include: {
          studentProfile: { include: { user: true, department: true } },
          approvals: { include: { approver: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.complaint.findMany({
        where: {
          OR: [
            { category: 'HOSTEL' },
            { location: { contains: 'hostel', mode: 'insensitive' } },
          ],
        },
        include: {
          studentProfile: { include: { user: true, department: true } },
          updates: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { submittedAt: 'desc' },
      }),
      prisma.announcement.findMany({
        where: { OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: 'WARDEN' } }] },
        orderBy: { publishedAt: 'desc' },
        take: 5,
      }),
      prisma.dashboardContent.findUnique({ where: { key: 'main' } }),
    ]);

    return sendSuccess(res, {
      dashboardContent,
      stats: {
        pendingOutpasses: outpasses.filter((o) => o.status === 'PENDING').length,
        approvedOutpasses: outpasses.filter((o) => o.status === 'APPROVED').length,
        rejectedOutpasses: outpasses.filter((o) => o.status === 'REJECTED').length,
        hostelComplaintsOpen: hostelComplaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length,
      },
      pendingRequests: outpasses
        .filter((o) => o.status === 'PENDING')
        .map((o) => ({ ...o, student: o.studentProfile })),
      recentOutpasses: outpasses.slice(0, 8).map((o) => ({ ...o, student: o.studentProfile })),
      hostelComplaints: hostelComplaints.map((c) => ({ ...c, student: c.studentProfile })),
      announcements,
    });
  })
);

export default router;
