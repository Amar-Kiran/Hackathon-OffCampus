import { PrismaClient, UserRole, ComplaintStatus } from '@prisma/client';
import { hashPassword, encryptQrToken } from '../src/utils/crypto';
import { hashToken } from '../src/utils/qr';
import {
  demoDepartments,
  demoClasses,
  demoSections,
  demoSubjects,
  demoUsers,
  demoStudentProfiles,
  demoTeacherProfiles,
  demoEnrollments,
  demoTeacherAssignments,
  demoExaminations,
  demoExamSchedules,
  demoMarks,
  demoAttendanceSessions,
  demoAttendanceRecords,
  demoAttendanceAudits,
  demoOutpasses,
  demoOutpassApprovals,
  demoOutpassVerifications,
  demoSecurityGuardProfiles,
  demoComplaints,
  demoEvents,
  demoEventRegistrations,
  demoAnnouncements,
  demoCampusBuildings,
  demoCampusLocations,
  demoCampusServices,
  demoDirectory,
  demoLostFound,
  demoEmergencyContacts,
  demoDashboardContent,
  demoBanners,
} from '../src/data/demoSeed';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Campus360 PostgreSQL database (batched, idempotent)...');

  await prisma.department.createMany({ data: demoDepartments, skipDuplicates: true });
  await prisma.class.createMany({ data: demoClasses, skipDuplicates: true });
  await prisma.section.createMany({ data: demoSections, skipDuplicates: true });
  await prisma.subject.createMany({ data: demoSubjects, skipDuplicates: true });
  // Seed/sync all 12 authoritative accounts from Campus360_Initial_Login_Credentials.docx
  const { seedInitialCredentials } = await import('./seed-credentials');
  await seedInitialCredentials(prisma);
  await prisma.studentProfile.createMany({ data: demoStudentProfiles, skipDuplicates: true });
  await prisma.teacherProfile.createMany({ data: demoTeacherProfiles, skipDuplicates: true });
  await prisma.securityGuardProfile.createMany({ data: demoSecurityGuardProfiles, skipDuplicates: true });
  await prisma.studentEnrollment.createMany({ data: demoEnrollments, skipDuplicates: true });
  await prisma.teacherAssignment.createMany({ data: demoTeacherAssignments, skipDuplicates: true });
  await prisma.examination.createMany({ data: demoExaminations, skipDuplicates: true });
  await prisma.examSchedule.createMany({
    data: demoExamSchedules.map((s) => ({ ...s, examDate: new Date(s.examDate) })),
    skipDuplicates: true,
  });
  await prisma.marksRecord.createMany({ data: demoMarks, skipDuplicates: true });
  await prisma.attendanceSession.createMany({
    data: demoAttendanceSessions.map((ses) => ({
      ...ses,
      lectureDate: new Date(ses.lectureDate),
      startedAt: new Date(ses.startedAt),
      closedAt: ses.closedAt ? new Date(ses.closedAt) : null,
    })),
    skipDuplicates: true,
  });
  await prisma.attendanceRecord.createMany({
    data: demoAttendanceRecords.map((ar) => ({ ...ar, markedAt: new Date(ar.markedAt) })),
    skipDuplicates: true,
  });
  await prisma.attendanceCorrectionAudit.createMany({
    data: demoAttendanceAudits.map((aud) => ({ ...aud, createdAt: new Date(aud.createdAt) })),
    skipDuplicates: true,
  });
  for (const op of demoOutpasses) {
    let extra: Record<string, any> = {};
    let nextStatus = op.status as string;
    if (op.id === 'op-2') {
      const rawExit = 'out_demo_0038_exit_token_initial';
      extra = { exitTokenHash: hashToken(rawExit), exitTokenEnc: encryptQrToken(rawExit) };
    } else if (op.id === 'op-6') {
      const rawExit = 'out_demo_0044_exit_consumed';
      const rawRet = 'in_demo_0044_return_token_active';
      nextStatus = 'EXITED';
      extra = {
        exitTokenHash: hashToken(rawExit),
        exitTokenEnc: null,
        exitTokenUsedAt: op.exitedAt ? new Date(op.exitedAt) : null,
        exitVerifiedAt: op.exitedAt ? new Date(op.exitedAt) : null,
        exitVerifiedById: 'usr-grd-1',
        returnTokenHash: hashToken(rawRet),
        returnTokenEnc: encryptQrToken(rawRet),
      };
    } else if (op.id === 'op-7') {
      const rawExit = 'out_demo_0030_exit_consumed';
      const rawRet = 'in_demo_0030_return_consumed';
      nextStatus = 'RETURNED';
      extra = {
        exitTokenHash: hashToken(rawExit),
        exitTokenEnc: null,
        exitTokenUsedAt: op.exitedAt ? new Date(op.exitedAt) : null,
        exitVerifiedAt: op.exitedAt ? new Date(op.exitedAt) : null,
        exitVerifiedById: 'usr-grd-1',
        returnTokenHash: hashToken(rawRet),
        returnTokenEnc: null,
        returnTokenUsedAt: op.returnedAt ? new Date(op.returnedAt) : null,
        returnVerifiedAt: op.returnedAt ? new Date(op.returnedAt) : null,
        returnVerifiedById: 'usr-grd-1',
      };
    } else if (op.id === 'op-8') {
      const rawExit = 'out_demo_0029_exit_expired';
      extra = { exitTokenHash: hashToken(rawExit), exitTokenEnc: encryptQrToken(rawExit) };
    }
    await prisma.outpassRequest.upsert({
      where: { id: op.id },
      update: { ...extra, status: nextStatus as any },
      create: {
        ...op,
        status: nextStatus as any,
        departureAt: new Date(op.departureAt),
        expectedReturnAt: new Date(op.expectedReturnAt),
        exitedAt: op.exitedAt ? new Date(op.exitedAt) : null,
        returnedAt: op.returnedAt ? new Date(op.returnedAt) : null,
        actualReturnAt: op.actualReturnAt ? new Date(op.actualReturnAt) : null,
        createdAt: new Date(op.createdAt),
        ...extra,
      },
    });
  }
  await prisma.outpassApproval.createMany({
    data: demoOutpassApprovals.map((opa) => ({ ...opa, decidedAt: new Date(opa.decidedAt) })),
    skipDuplicates: true,
  });
  await prisma.outpassVerification.createMany({
    data: demoOutpassVerifications.map((ov) => ({
      ...ov,
      verifiedAt: new Date(ov.verifiedAt),
      createdAt: new Date(ov.createdAt),
    })),
    skipDuplicates: true,
  });

  await prisma.complaint.createMany({
    data: demoComplaints.map(({ updates: _u, assignedDepartmentId: _a, ...c }) => ({
      ...c,
      submittedAt: new Date(c.submittedAt),
      resolvedAt: c.resolvedAt ? new Date(c.resolvedAt) : null,
    })),
    skipDuplicates: true,
  });
  await prisma.complaintAssignment.createMany({
    data: demoComplaints
      .filter((c) => Boolean(c.assignedDepartmentId))
      .map((c) => ({
        id: `casg-${c.id}`,
        complaintId: c.id,
        departmentId: c.assignedDepartmentId as string,
      })),
    skipDuplicates: true,
  });
  await prisma.complaintUpdate.createMany({
    data: demoComplaints.flatMap((c) =>
      c.updates.map((u) => ({
        id: u.id,
        complaintId: c.id,
        actorName: u.actorName,
        actorRole: u.actorRole,
        status: u.status as ComplaintStatus,
        message: u.message,
        createdAt: new Date(u.createdAt),
      }))
    ),
    skipDuplicates: true,
  });

  await prisma.event.createMany({
    data: demoEvents.map((e) => ({
      ...e,
      eventDate: new Date(e.eventDate),
      registrationDeadline: e.registrationDeadline ? new Date(e.registrationDeadline) : null,
    })),
    skipDuplicates: true,
  });
  await prisma.eventRegistration.createMany({
    data: demoEventRegistrations.map((er) => ({ ...er, registeredAt: new Date(er.registeredAt) })),
    skipDuplicates: true,
  });
  await prisma.announcement.createMany({
    data: demoAnnouncements.map((a) => ({
      ...a,
      targetRoles: [...a.targetRoles],
      publishedAt: new Date(a.publishedAt),
    })),
    skipDuplicates: true,
  });
  await prisma.campusBuilding.createMany({ data: demoCampusBuildings, skipDuplicates: true });
  await prisma.campusLocation.createMany({ data: demoCampusLocations, skipDuplicates: true });
  await prisma.campusService.createMany({ data: demoCampusServices, skipDuplicates: true });
  await prisma.departmentDirectory.createMany({ data: demoDirectory, skipDuplicates: true });
  await prisma.lostFoundItem.createMany({
    data: demoLostFound.map((lf) => ({ ...lf, itemDate: new Date(lf.itemDate) })),
    skipDuplicates: true,
  });
  await prisma.emergencyContact.createMany({ data: demoEmergencyContacts, skipDuplicates: true });
  await prisma.dashboardContent.upsert({
    where: { key: demoDashboardContent.key },
    update: demoDashboardContent,
    create: demoDashboardContent,
  });
  await prisma.campusBanner.createMany({ data: demoBanners, skipDuplicates: true });

  console.log('Campus360 seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
