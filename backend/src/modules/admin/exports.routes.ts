import { Router, Response } from 'express';
import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { AppError } from '../../utils/errors';

const router = Router();

export const EXPORT_DATASETS = [
  'students',
  'teachers',
  'wardens',
  'security-guards',
  'departments',
  'classes',
  'sections',
  'subjects',
  'student-attendance',
  'attendance-reports',
  'outpass-records',
  'complaints',
  'events',
  'event-registrations',
  'marks',
  'exam-schedules',
] as const;

type ExportDataset = (typeof EXPORT_DATASETS)[number];

interface ExportPayload {
  title: string;
  fileName: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

function fmtDate(val: unknown): string {
  if (!val) return '';
  const d = new Date(val as any);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sendCsv(res: Response, payload: ExportPayload) {
  const lines = [
    payload.columns.map(escapeCsvCell).join(','),
    ...payload.rows.map((row) => payload.columns.map((c) => escapeCsvCell(row[c])).join(',')),
  ];
  const csv = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${payload.fileName}.csv"`);
  return res.status(200).send(csv);
}

function sendXlsx(res: Response, payload: ExportPayload) {
  const normalizedRows =
    payload.rows.length > 0
      ? payload.rows.map((r) => {
          const out: Record<string, string | number> = {};
          for (const col of payload.columns) {
            const v = r[col];
            out[col] = v === null || v === undefined ? '' : typeof v === 'number' ? v : String(v);
          }
          return out;
        })
      : [Object.fromEntries(payload.columns.map((c) => [c, '']))];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(normalizedRows, { header: payload.columns });
  ws['!cols'] = payload.columns.map((col) => ({
    wch: Math.min(40, Math.max(col.length + 4, 16)),
  }));
  if (payload.rows.length === 0) {
    XLSX.utils.sheet_add_aoa(ws, [['No matching records found.']], { origin: 'A2' });
  }
  XLSX.utils.book_append_sheet(wb, ws, payload.title.slice(0, 31));
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${payload.fileName}.xlsx"`);
  return res.status(200).send(buffer);
}

function sendPdf(res: Response, payload: ExportPayload) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${payload.fileName}.pdf"`);

  const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
  doc.pipe(res);

  doc.fontSize(16).fillColor('#0f2557').text(`Campus360 — ${payload.title}`, { align: 'left' });
  doc
    .fontSize(9)
    .fillColor('#64748b')
    .text(`Generated: ${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC · Total records: ${payload.rows.length}`);
  doc.moveDown(0.8);

  if (payload.rows.length === 0) {
    doc.fontSize(11).fillColor('#334155').text('No matching records found for the selected filters.');
    doc.end();
    return;
  }

  const usableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const colWidth = usableWidth / Math.max(1, payload.columns.length);
  const startX = doc.page.margins.left;
  let y = doc.y;

  const drawHeader = () => {
    doc.rect(startX, y, usableWidth, 20).fill('#0f2557');
    doc.fontSize(7.5).fillColor('#ffffff');
    payload.columns.forEach((col, i) => {
      doc.text(col, startX + i * colWidth + 3, y + 6, {
        width: colWidth - 6,
        height: 12,
        ellipsis: true,
        lineBreak: false,
      });
    });
    y += 22;
  };

  drawHeader();

  for (let rIdx = 0; rIdx < payload.rows.length; rIdx++) {
    const row = payload.rows[rIdx];
    if (y > doc.page.height - doc.page.margins.bottom - 24) {
      doc.addPage({ margin: 36, size: 'A4', layout: 'landscape' });
      y = doc.page.margins.top;
      drawHeader();
    }
    if (rIdx % 2 === 1) {
      doc.rect(startX, y, usableWidth, 16).fill('#f8fafc');
    }
    doc.fontSize(7).fillColor('#1e293b');
    payload.columns.forEach((col, i) => {
      const text = row[col] === null || row[col] === undefined ? '' : String(row[col]);
      doc.text(text, startX + i * colWidth + 3, y + 4, {
        width: colWidth - 6,
        height: 12,
        ellipsis: true,
        lineBreak: false,
      });
    });
    y += 17;
  }

  doc.end();
}

async function buildDataset(dataset: ExportDataset, query: Record<string, string>): Promise<ExportPayload> {
  const search = (query.search || '').trim().toLowerCase();
  const departmentId = (query.departmentId || '').trim();
  const status = (query.status || '').trim().toUpperCase();
  const eventId = (query.eventId || '').trim();
  const threshold = Math.min(100, Math.max(1, Number(query.threshold || 75)));
  const isDemo = getDataMode() === 'demo-fallback';

  switch (dataset) {
    case 'students': {
      const items = isDemo
        ? demoStore.studentProfiles.map((s) => demoStore.hydrateStudent(s))
        : await prisma.studentProfile.findMany({
            where: {
              ...(departmentId ? { departmentId } : {}),
              ...(search
                ? {
                    OR: [
                      { studentId: { contains: search, mode: 'insensitive' } },
                      { user: { fullName: { contains: search, mode: 'insensitive' } } },
                      { user: { email: { contains: search, mode: 'insensitive' } } },
                    ],
                  }
                : {}),
            },
            include: {
              user: { select: { fullName: true, email: true, phone: true, isActive: true } },
              department: { select: { code: true, name: true } },
              enrollments: { include: { class: { select: { name: true } }, section: { select: { name: true } } }, take: 1 },
            },
            orderBy: { studentId: 'asc' },
          });
      return {
        title: 'Students Directory',
        fileName: 'campus360-students',
        columns: ['Student ID', 'Full Name', 'Email', 'Phone', 'Department', 'Class', 'Section', 'Year', 'Semester', 'Hostel Block', 'Hostel Room', 'Status'],
        rows: items.map((s: any) => ({
          'Student ID': s.studentId,
          'Full Name': s.user?.fullName || '',
          Email: s.user?.email || '',
          Phone: s.user?.phone || '',
          Department: s.department?.code || '',
          Class: s.enrollments?.[0]?.class?.name || '',
          Section: s.enrollments?.[0]?.section?.name || '',
          Year: s.year,
          Semester: s.semester,
          'Hostel Block': s.hostelBlock || '',
          'Hostel Room': s.hostelRoom || '',
          Status: s.user?.isActive === false ? 'Inactive' : 'Active',
        })),
      };
    }

    case 'teachers': {
      const items = isDemo
        ? demoStore.teacherProfiles.map((t) => demoStore.hydrateTeacher(t))
        : await prisma.teacherProfile.findMany({
            where: { ...(departmentId ? { departmentId } : {}) },
            include: {
              user: { select: { fullName: true, email: true, phone: true, isActive: true } },
              department: { select: { code: true, name: true } },
              assignments: { include: { subject: { select: { code: true } } } },
            },
            orderBy: { employeeId: 'asc' },
          });
      return {
        title: 'Teachers Directory',
        fileName: 'campus360-teachers',
        columns: ['Employee ID', 'Full Name', 'Email', 'Phone', 'Department', 'Designation', 'Office Room', 'Specialization', 'Assigned Subjects', 'Status'],
        rows: items
          .filter((t: any) => !search || `${t.employeeId} ${t.user?.fullName} ${t.user?.email}`.toLowerCase().includes(search))
          .map((t: any) => ({
            'Employee ID': t.employeeId,
            'Full Name': t.user?.fullName || '',
            Email: t.user?.email || '',
            Phone: t.user?.phone || '',
            Department: t.department?.code || '',
            Designation: t.designation,
            'Office Room': t.officeRoom || '',
            Specialization: t.specialization || '',
            'Assigned Subjects': (t.assignments || []).map((a: any) => a.subject?.code).filter(Boolean).join('; '),
            Status: t.user?.isActive === false ? 'Inactive' : 'Active',
          })),
      };
    }

    case 'wardens': {
      const items = isDemo
        ? demoStore.users.filter((u) => u.role === 'WARDEN')
        : await prisma.user.findMany({
            where: { role: 'WARDEN' },
            select: { fullName: true, email: true, phone: true, isActive: true, lastLoginAt: true, createdAt: true },
            orderBy: { fullName: 'asc' },
          });
      return {
        title: 'Wardens Directory',
        fileName: 'campus360-wardens',
        columns: ['Full Name', 'Email', 'Phone', 'Status', 'Last Login', 'Created At'],
        rows: items
          .filter((w: any) => !search || `${w.fullName} ${w.email}`.toLowerCase().includes(search))
          .map((w: any) => ({
            'Full Name': w.fullName,
            Email: w.email,
            Phone: w.phone || '',
            Status: w.isActive === false ? 'Inactive' : 'Active',
            'Last Login': fmtDate(w.lastLoginAt),
            'Created At': fmtDate(w.createdAt),
          })),
      };
    }

    case 'security-guards': {
      const items = isDemo
        ? demoStore.securityGuardProfiles.map((g) => demoStore.hydrateGuard(g))
        : await prisma.securityGuardProfile.findMany({
            include: {
              user: { select: { fullName: true, email: true, phone: true, isActive: true, lastLoginAt: true } },
              _count: { select: { verifications: true } },
            },
            orderBy: { guardId: 'asc' },
          });
      return {
        title: 'Security Guards Directory',
        fileName: 'campus360-security-guards',
        columns: ['Guard ID', 'Badge', 'Full Name', 'Email', 'Phone', 'Gate Location', 'Shift', 'Total Verifications', 'Status'],
        rows: items
          .filter((g: any) => !search || `${g.guardId} ${g.user?.fullName} ${g.gateLocation}`.toLowerCase().includes(search))
          .map((g: any) => ({
            'Guard ID': g.guardId,
            Badge: g.badgeNumber || '',
            'Full Name': g.user?.fullName || '',
            Email: g.user?.email || '',
            Phone: g.user?.phone || '',
            'Gate Location': g.gateLocation,
            Shift: g.shift,
            'Total Verifications': g._count?.verifications ?? 0,
            Status: g.user?.isActive === false ? 'Inactive' : 'Active',
          })),
      };
    }

    case 'departments': {
      const items = isDemo
        ? demoStore.departments
        : await prisma.department.findMany({
            where: { isArchived: false },
            include: { _count: { select: { classes: { where: { isArchived: false } }, subjects: true, students: true, teachers: true } } },
            orderBy: { name: 'asc' },
          });
      return {
        title: 'Departments',
        fileName: 'campus360-departments',
        columns: ['Code', 'Name', 'Building', 'Head Name', 'Email', 'Phone', 'Classes', 'Subjects', 'Students', 'Teachers'],
        rows: items
          .filter((d: any) => !search || `${d.code} ${d.name}`.toLowerCase().includes(search))
          .map((d: any) => ({
            Code: d.code,
            Name: d.name,
            Building: d.building || '',
            'Head Name': d.headName || '',
            Email: d.email || '',
            Phone: d.phone || '',
            Classes: d._count?.classes ?? 0,
            Subjects: d._count?.subjects ?? 0,
            Students: d._count?.students ?? 0,
            Teachers: d._count?.teachers ?? 0,
          })),
      };
    }

    case 'classes': {
      const items = isDemo
        ? demoStore.classes.map((c) => ({ ...c, department: demoStore.departments.find((d) => d.id === c.departmentId), sections: demoStore.sections.filter((s) => s.classId === c.id) }))
        : await prisma.class.findMany({
            where: { isArchived: false, ...(departmentId ? { departmentId } : {}) },
            include: { department: true, sections: { where: { isArchived: false } }, _count: { select: { enrollments: true, subjects: true } } },
            orderBy: { name: 'asc' },
          });
      return {
        title: 'Classes',
        fileName: 'campus360-classes',
        columns: ['Class Name', 'Department', 'Year', 'Semester', 'Sections', 'Subjects', 'Enrollments'],
        rows: items.map((c: any) => ({
          'Class Name': c.name,
          Department: c.department?.code || '',
          Year: c.year,
          Semester: c.semester,
          Sections: (c.sections || []).map((s: any) => s.name).join(', '),
          Subjects: c._count?.subjects ?? 0,
          Enrollments: c._count?.enrollments ?? 0,
        })),
      };
    }

    case 'sections': {
      const items = isDemo
        ? demoStore.sections.map((s) => ({ ...s, class: demoStore.classes.find((c) => c.id === s.classId) }))
        : await prisma.section.findMany({
            where: { isArchived: false, ...(departmentId ? { class: { departmentId } } : {}) },
            include: { class: { include: { department: true } }, _count: { select: { enrollments: true, assignments: true } } },
            orderBy: [{ class: { name: 'asc' } }, { name: 'asc' }],
          });
      return {
        title: 'Sections',
        fileName: 'campus360-sections',
        columns: ['Department', 'Class', 'Section', 'Room', 'Enrolled Students', 'Faculty Assignments'],
        rows: items.map((s: any) => ({
          Department: s.class?.department?.code || '',
          Class: s.class?.name || '',
          Section: s.name,
          Room: s.room || '',
          'Enrolled Students': s._count?.enrollments ?? 0,
          'Faculty Assignments': s._count?.assignments ?? 0,
        })),
      };
    }

    case 'subjects': {
      const items = isDemo
        ? demoStore.subjects.map((s) => ({ ...s, department: demoStore.departments.find((d) => d.id === s.departmentId), class: demoStore.classes.find((c) => c.id === s.classId) }))
        : await prisma.subject.findMany({
            where: { ...(departmentId ? { departmentId } : {}) },
            include: {
              department: true,
              class: true,
              assignments: { include: { teacherProfile: { include: { user: { select: { fullName: true } } } }, section: { select: { name: true } } } },
            },
            orderBy: { code: 'asc' },
          });
      return {
        title: 'Subjects Catalog',
        fileName: 'campus360-subjects',
        columns: ['Code', 'Subject Name', 'Department', 'Class', 'Semester', 'Credits', 'Assigned Faculty'],
        rows: items
          .filter((s: any) => !search || `${s.code} ${s.name}`.toLowerCase().includes(search))
          .map((s: any) => ({
            Code: s.code,
            'Subject Name': s.name,
            Department: s.department?.code || '',
            Class: s.class?.name || '',
            Semester: s.semester,
            Credits: s.credits,
            'Assigned Faculty': (s.assignments || []).map((a: any) => `${a.teacherProfile?.user?.fullName || ''} (Sec ${a.section?.name || ''})`).filter(Boolean).join('; '),
          })),
      };
    }

    case 'student-attendance': {
      const items = isDemo
        ? demoStore.attendanceRecords
        : await prisma.attendanceRecord.findMany({
            where: {
              ...(status ? { status: status as any } : {}),
              ...(departmentId ? { studentProfile: { departmentId } } : {}),
            },
            include: {
              studentProfile: { include: { user: { select: { fullName: true } }, department: { select: { code: true } } } },
              session: { include: { subject: { select: { code: true, name: true } }, section: { select: { name: true } } } },
            },
            orderBy: { markedAt: 'desc' },
            take: 5000,
          });
      return {
        title: 'Student Attendance Records',
        fileName: 'campus360-student-attendance',
        columns: ['Session Code', 'Date', 'Student ID', 'Student Name', 'Department', 'Subject', 'Section', 'Status', 'Source', 'Correction Reason'],
        rows: items.map((r: any) => ({
          'Session Code': r.session?.sessionCode || '',
          Date: fmtDate(r.markedAt),
          'Student ID': r.studentProfile?.studentId || '',
          'Student Name': r.studentProfile?.user?.fullName || '',
          Department: r.studentProfile?.department?.code || '',
          Subject: r.session?.subject ? `${r.session.subject.code} - ${r.session.subject.name}` : '',
          Section: r.session?.section?.name || '',
          Status: r.status,
          Source: r.source,
          'Correction Reason': r.correctionReason || '',
        })),
      };
    }

    case 'attendance-reports': {
      const students = isDemo
        ? []
        : await prisma.studentProfile.findMany({
            where: { ...(departmentId ? { departmentId } : {}) },
            include: {
              user: { select: { fullName: true, email: true } },
              department: { select: { code: true } },
              attendanceRecords: true,
            },
            orderBy: { studentId: 'asc' },
          });
      return {
        title: `Attendance Summary Report (Threshold ${threshold}%)`,
        fileName: 'campus360-attendance-report',
        columns: ['Student ID', 'Full Name', 'Email', 'Department', 'Total Sessions', 'Present', 'Absent', 'Attendance %', 'Shortage Flag'],
        rows: students.map((st: any) => {
          const total = st.attendanceRecords.length;
          const present = st.attendanceRecords.filter((r: any) => r.status === 'PRESENT').length;
          const pct = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;
          return {
            'Student ID': st.studentId,
            'Full Name': st.user?.fullName || '',
            Email: st.user?.email || '',
            Department: st.department?.code || '',
            'Total Sessions': total,
            Present: present,
            Absent: total - present,
            'Attendance %': pct,
            'Shortage Flag': total > 0 && pct < threshold ? 'LOW ATTENDANCE' : total === 0 ? 'NO DATA' : 'OK',
          };
        }),
      };
    }

    case 'outpass-records': {
      const items = isDemo
        ? demoStore.outpasses
        : await prisma.outpassRequest.findMany({
            where: {
              ...(status ? { status: status as any } : {}),
              ...(departmentId ? { studentProfile: { departmentId } } : {}),
            },
            include: {
              studentProfile: { include: { user: { select: { fullName: true } }, department: { select: { code: true } } } },
            },
            orderBy: { createdAt: 'desc' },
            take: 5000,
          });
      return {
        title: 'Digital Outpass Records',
        fileName: 'campus360-outpass-records',
        columns: ['Outpass Code', 'Student ID', 'Student Name', 'Department', 'Destination', 'Reason', 'Departure', 'Expected Return', 'Exited At', 'Returned At', 'Status', 'Exit Gate', 'Return Gate', 'Overdue', 'Archived'],
        rows: items.map((o: any) => ({
          'Outpass Code': o.outpassCode,
          'Student ID': o.studentProfile?.studentId || '',
          'Student Name': o.studentProfile?.user?.fullName || '',
          Department: o.studentProfile?.department?.code || '',
          Destination: o.destination,
          Reason: o.reason,
          Departure: fmtDate(o.departureAt),
          'Expected Return': fmtDate(o.expectedReturnAt),
          'Exited At': fmtDate(o.exitedAt),
          'Returned At': fmtDate(o.returnedAt),
          Status: o.status,
          'Exit Gate': o.exitGate || '',
          'Return Gate': o.returnGate || '',
          Overdue: o.isOverdue ? 'YES' : 'NO',
          Archived: o.deletedAt ? 'YES' : 'NO',
        })),
      };
    }

    case 'complaints': {
      const items = isDemo
        ? demoStore.complaints
        : await prisma.complaint.findMany({
            where: {
              ...(status ? { status: status as any } : {}),
              ...(query.category ? { category: query.category.toUpperCase() as any } : {}),
            },
            include: {
              studentProfile: { include: { user: { select: { fullName: true } }, department: { select: { code: true } } } },
              assignments: { include: { department: { select: { name: true } } }, orderBy: { assignedAt: 'desc' }, take: 1 },
            },
            orderBy: { submittedAt: 'desc' },
          });
      return {
        title: 'Complaints Report',
        fileName: 'campus360-complaints',
        columns: ['Code', 'Title', 'Category', 'Location', 'Student ID', 'Student Name', 'Assigned Dept', 'Status', 'Submitted At', 'Resolved At', 'Resolution Notes'],
        rows: items.map((c: any) => ({
          Code: c.complaintCode,
          Title: c.title,
          Category: c.category,
          Location: c.location,
          'Student ID': c.studentProfile?.studentId || '',
          'Student Name': c.studentProfile?.user?.fullName || '',
          'Assigned Dept': c.assignments?.[0]?.department?.name || '',
          Status: c.status,
          'Submitted At': fmtDate(c.submittedAt),
          'Resolved At': fmtDate(c.resolvedAt),
          'Resolution Notes': c.resolutionNotes || c.rejectionReason || '',
        })),
      };
    }

    case 'events': {
      const items = isDemo
        ? demoStore.events
        : await prisma.event.findMany({
            where: { ...(status ? { status: status as any } : {}) },
            include: { registrations: { where: { status: 'REGISTERED' }, select: { id: true } } },
            orderBy: { eventDate: 'desc' },
          });
      return {
        title: 'Campus Events',
        fileName: 'campus360-events',
        columns: ['Title', 'Category', 'Date', 'Start', 'End', 'Venue', 'Organizer', 'Deadline', 'Max Participants', 'Registrations', 'Status'],
        rows: items.map((e: any) => ({
          Title: e.title,
          Category: e.category,
          Date: fmtDate(e.eventDate).slice(0, 10),
          Start: e.startTime,
          End: e.endTime,
          Venue: e.venue,
          Organizer: e.organizer,
          Deadline: fmtDate(e.registrationDeadline).slice(0, 10),
          'Max Participants': e.maxParticipants ?? '',
          Registrations: e.registrations?.length ?? e.registrationCount ?? 0,
          Status: e.status,
        })),
      };
    }

    case 'event-registrations': {
      const items = isDemo
        ? []
        : await prisma.eventRegistration.findMany({
            where: { ...(eventId ? { eventId } : {}) },
            include: {
              event: { select: { title: true, eventDate: true, venue: true } },
              user: {
                select: {
                  fullName: true,
                  email: true,
                  phone: true,
                  studentProfile: {
                    select: {
                      studentId: true,
                      year: true,
                      department: { select: { code: true } },
                      enrollments: { include: { class: { select: { name: true } } }, take: 1 },
                    },
                  },
                },
              },
            },
            orderBy: { registeredAt: 'desc' },
          });
      return {
        title: 'Event Registrations',
        fileName: eventId ? `campus360-event-${eventId}-registrations` : 'campus360-event-registrations',
        columns: ['Event', 'Event Date', 'Participant Name', 'Student ID', 'Department', 'Class / Year', 'Email', 'Phone', 'Notes', 'Status', 'Registered At'],
        rows: items
          .filter((r: any) => !search || `${r.participantName || r.user?.fullName} ${r.studentIdCode || r.user?.studentProfile?.studentId} ${r.email || r.user?.email}`.toLowerCase().includes(search))
          .map((r: any) => ({
            Event: r.event?.title || '',
            'Event Date': fmtDate(r.event?.eventDate).slice(0, 10),
            'Participant Name': r.participantName || r.user?.fullName || '',
            'Student ID': r.studentIdCode || r.user?.studentProfile?.studentId || '',
            Department: r.department || r.user?.studentProfile?.department?.code || '',
            'Class / Year': r.year || r.user?.studentProfile?.enrollments?.[0]?.class?.name || (r.user?.studentProfile?.year ? `Year ${r.user.studentProfile.year}` : ''),
            Email: r.email || r.user?.email || '',
            Phone: r.phone || r.user?.phone || '',
            Notes: r.notes || '',
            Status: r.status,
            'Registered At': fmtDate(r.registeredAt),
          })),
      };
    }

    case 'marks': {
      const items = isDemo
        ? []
        : await prisma.marksRecord.findMany({
            where: { ...(departmentId ? { studentProfile: { departmentId } } : {}) },
            include: {
              examination: { select: { name: true, examType: true, academicYear: true } },
              subject: { select: { code: true, name: true } },
              studentProfile: { include: { user: { select: { fullName: true } }, department: { select: { code: true } } } },
            },
            orderBy: { updatedAt: 'desc' },
          });
      return {
        title: 'Marks Records',
        fileName: 'campus360-marks',
        columns: ['Examination', 'Academic Year', 'Student ID', 'Student Name', 'Department', 'Subject Code', 'Subject Name', 'Marks Obtained', 'Max Marks', 'Grade', 'Remarks', 'Updated At'],
        rows: items.map((m: any) => ({
          Examination: m.examination?.name || '',
          'Academic Year': m.examination?.academicYear || '',
          'Student ID': m.studentProfile?.studentId || '',
          'Student Name': m.studentProfile?.user?.fullName || '',
          Department: m.studentProfile?.department?.code || '',
          'Subject Code': m.subject?.code || '',
          'Subject Name': m.subject?.name || '',
          'Marks Obtained': m.marksObtained,
          'Max Marks': m.maxMarks,
          Grade: m.grade || '',
          Remarks: m.remarks || '',
          'Updated At': fmtDate(m.updatedAt),
        })),
      };
    }

    case 'exam-schedules': {
      const items = isDemo
        ? []
        : await prisma.examSchedule.findMany({
            where: { ...(departmentId ? { departmentId } : {}) },
            include: {
              department: { select: { code: true } },
              class: { select: { name: true } },
              subject: { select: { code: true, name: true } },
            },
            orderBy: { examDate: 'asc' },
          });
      return {
        title: 'Examination Schedules',
        fileName: 'campus360-exam-schedules',
        columns: ['Exam Name', 'Department', 'Class', 'Subject Code', 'Subject Name', 'Exam Date', 'Start Time', 'End Time', 'Venue', 'Published', 'Instructions'],
        rows: items.map((e: any) => ({
          'Exam Name': e.examName,
          Department: e.department?.code || '',
          Class: e.class?.name || '',
          'Subject Code': e.subject?.code || '',
          'Subject Name': e.subject?.name || '',
          'Exam Date': fmtDate(e.examDate).slice(0, 10),
          'Start Time': e.startTime,
          'End Time': e.endTime,
          Venue: e.venue,
          Published: e.isPublished ? 'PUBLISHED' : 'DRAFT',
          Instructions: e.instructions || '',
        })),
      };
    }
  }
}

router.get(
  '/:dataset',
  asyncHandler(async (req, res) => {
    const dataset = String(req.params.dataset || '').trim().toLowerCase() as ExportDataset;
    if (!EXPORT_DATASETS.includes(dataset)) {
      throw new AppError(`Unsupported export dataset "${dataset}".`, 400);
    }
    const format = String(req.query.format || 'csv').trim().toLowerCase();
    if (!['csv', 'xlsx', 'pdf'].includes(format)) {
      throw new AppError('Unsupported export format. Use csv, xlsx, or pdf.', 400);
    }

    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (typeof v === 'string') query[k] = v;
    }

    const payload = await buildDataset(dataset, query);
    if (format === 'csv') return sendCsv(res, payload);
    if (format === 'xlsx') return sendXlsx(res, payload);
    return sendPdf(res, payload);
  })
);

export default router;
