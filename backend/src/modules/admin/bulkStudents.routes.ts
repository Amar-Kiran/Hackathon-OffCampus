import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { hashPassword } from '../../utils/crypto';
import { generateUniqueStudentCredentials } from '../../utils/credentials';
import { AppError } from '../../utils/errors';

const router = Router();

const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || '').toLowerCase();
    const okExt = lower.endsWith('.csv') || lower.endsWith('.xlsx') || lower.endsWith('.xls');
    if (!okExt) {
      cb(new AppError('Only CSV (.csv) or Excel (.xlsx, .xls) files are supported.', 400));
      return;
    }
    cb(null, true);
  },
});

const TEMPLATE_HEADERS = [
  'fullName',
  'studentId',
  'email',
  'phone',
  'departmentCode',
  'className',
  'sectionName',
  'year',
  'semester',
  'hostelBlock',
  'hostelRoom',
  'guardianName',
  'guardianPhone',
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ParsedRowInput {
  rowNumber: number;
  fullName: string;
  studentId: string;
  email: string;
  phone: string;
  departmentCode: string;
  className: string;
  sectionName: string;
  year: number;
  semester: number;
  hostelBlock: string;
  hostelRoom: string;
  guardianName: string;
  guardianPhone: string;
}

interface ValidatedRow extends ParsedRowInput {
  status: 'VALID' | 'INVALID' | 'DUPLICATE';
  errors: string[];
  resolvedDepartmentId?: string;
  resolvedDepartmentCode?: string;
  resolvedClassId?: string;
  resolvedSectionId?: string;
}

function pickField(raw: Record<string, unknown>, keys: string[]): string {
  for (const k of Object.keys(raw)) {
    const normalized = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (keys.includes(normalized)) {
      const val = raw[k];
      return val === null || val === undefined ? '' : String(val).trim();
    }
  }
  return '';
}

function parseSpreadsheetBuffer(buffer: Buffer): ParsedRowInput[] {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'buffer' });
  } catch {
    throw new AppError('Could not read spreadsheet file. Please upload a valid CSV or XLSX file.', 400);
  }
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new AppError('The uploaded file contains no sheets.', 400);
  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (rawRows.length === 0) throw new AppError('The uploaded file contains no data rows.', 400);
  if (rawRows.length > 500) throw new AppError('Maximum 500 student rows allowed per upload.', 400);

  return rawRows.map((raw, idx) => ({
    rowNumber: idx + 2, // 1-indexed header row
    fullName: pickField(raw, ['fullname', 'name', 'studentname']),
    studentId: pickField(raw, ['studentid', 'rollnumber', 'rollno', 'id']),
    email: pickField(raw, ['email', 'emailaddress']).toLowerCase(),
    phone: pickField(raw, ['phone', 'phonenumber', 'mobile']),
    departmentCode: pickField(raw, ['departmentcode', 'department', 'dept', 'deptcode']),
    className: pickField(raw, ['classname', 'class', 'programme', 'course']),
    sectionName: pickField(raw, ['sectionname', 'section', 'sec']),
    year: Number(pickField(raw, ['year', 'academicyear']) || '1'),
    semester: Number(pickField(raw, ['semester', 'sem']) || '1'),
    hostelBlock: pickField(raw, ['hostelblock', 'hostel']),
    hostelRoom: pickField(raw, ['hostelroom', 'room']),
    guardianName: pickField(raw, ['guardianname', 'guardian']),
    guardianPhone: pickField(raw, ['guardianphone']),
  }));
}

async function validateParsedRows(rows: ParsedRowInput[]): Promise<ValidatedRow[]> {
  const isDemo = getDataMode() === 'demo-fallback';
  const [departments, classes, sections, existingStudents, existingUsers] = isDemo
    ? [
        demoStore.departments,
        demoStore.classes,
        demoStore.sections,
        demoStore.studentProfiles.map((s) => ({ studentId: s.studentId })),
        demoStore.users.map((u) => ({ email: u.email })),
      ]
    : await Promise.all([
        prisma.department.findMany({ where: { isArchived: false } }),
        prisma.class.findMany({ where: { isArchived: false } }),
        prisma.section.findMany({ where: { isArchived: false } }),
        prisma.studentProfile.findMany({ select: { studentId: true } }),
        prisma.user.findMany({ select: { email: true } }),
      ]);

  const existingStudentIds = new Set(existingStudents.map((s) => s.studentId.toLowerCase()));
  const existingEmails = new Set(existingUsers.map((u) => u.email.toLowerCase()));
  const seenFileStudentIds = new Set<string>();
  const seenFileEmails = new Set<string>();

  return rows.map((row) => {
    const errors: string[] = [];
    let isDuplicate = false;

    if (!row.fullName || row.fullName.length < 2) errors.push('Full name is required (min 2 chars).');
    if (!row.studentId || row.studentId.length < 2) errors.push('Student ID / Roll Number is required.');

    if (row.studentId) {
      const sidKey = row.studentId.toLowerCase();
      if (existingStudentIds.has(sidKey)) {
        errors.push(`Duplicate Student ID "${row.studentId}" already exists.`);
        isDuplicate = true;
      } else if (seenFileStudentIds.has(sidKey)) {
        errors.push(`Duplicate Student ID "${row.studentId}" repeated in file.`);
        isDuplicate = true;
      }
      seenFileStudentIds.add(sidKey);
    }

    if (row.email) {
      if (!EMAIL_RE.test(row.email)) {
        errors.push(`Invalid email format "${row.email}".`);
      } else if (existingEmails.has(row.email)) {
        errors.push(`Duplicate email "${row.email}" already exists.`);
        isDuplicate = true;
      } else if (seenFileEmails.has(row.email)) {
        errors.push(`Duplicate email "${row.email}" repeated in file.`);
        isDuplicate = true;
      }
      seenFileEmails.add(row.email);
    }

    if (!Number.isInteger(row.year) || row.year < 1 || row.year > 5) {
      errors.push('Year must be an integer between 1 and 5.');
    }
    if (!Number.isInteger(row.semester) || row.semester < 1 || row.semester > 10) {
      errors.push('Semester must be an integer between 1 and 10.');
    }

    // Match department by code or name (case-insensitive)
    const deptKey = row.departmentCode.toLowerCase();
    const dept = deptKey
      ? departments.find(
          (d: any) => d.code.toLowerCase() === deptKey || d.name.toLowerCase() === deptKey
        )
      : undefined;
    if (!dept) {
      errors.push(
        row.departmentCode
          ? `Department "${row.departmentCode}" does not exist.`
          : 'Department code/name is required.'
      );
    }

    let matchedClass: any = undefined;
    let matchedSection: any = undefined;

    if (row.className && dept) {
      const clsKey = row.className.toLowerCase();
      matchedClass = classes.find(
        (c: any) => c.departmentId === dept.id && c.name.toLowerCase() === clsKey
      );
      if (!matchedClass) {
        errors.push(`Class "${row.className}" not found under department ${dept.code}.`);
      }
    }

    if (row.sectionName) {
      const secKey = row.sectionName.toLowerCase();
      if (matchedClass) {
        matchedSection = sections.find(
          (s: any) => s.classId === matchedClass.id && s.name.toLowerCase() === secKey
        );
      } else if (dept) {
        const deptClassIds = new Set(classes.filter((c: any) => c.departmentId === dept.id).map((c: any) => c.id));
        matchedSection = sections.find(
          (s: any) => deptClassIds.has(s.classId) && s.name.toLowerCase() === secKey
        );
        if (matchedSection) {
          matchedClass = classes.find((c: any) => c.id === matchedSection.classId);
        }
      }
      if (!matchedSection) {
        errors.push(`Section "${row.sectionName}" not found${matchedClass ? ` in class "${matchedClass.name}"` : ''}.`);
      }
    }

    const status: ValidatedRow['status'] = errors.length === 0 ? 'VALID' : isDuplicate ? 'DUPLICATE' : 'INVALID';
    return {
      ...row,
      status,
      errors,
      resolvedDepartmentId: dept?.id,
      resolvedDepartmentCode: dept?.code,
      resolvedClassId: matchedClass?.id,
      resolvedSectionId: matchedSection?.id,
    };
  });
}

// GET /api/admin/students/bulk-template?format=csv|xlsx
router.get(
  '/bulk-template',
  asyncHandler(async (req, res) => {
    const format = String(req.query.format || 'csv').toLowerCase();
    const sampleDept =
      getDataMode() === 'demo-fallback'
        ? demoStore.departments[0]?.code || 'CSE'
        : (await prisma.department.findFirst({ where: { isArchived: false }, select: { code: true } }))?.code || 'CSE';
    const sampleClass =
      getDataMode() === 'demo-fallback'
        ? demoStore.classes[0]?.name || ''
        : (await prisma.class.findFirst({ where: { isArchived: false }, select: { name: true } }))?.name || '';
    const sampleSection =
      getDataMode() === 'demo-fallback'
        ? demoStore.sections[0]?.name || ''
        : (await prisma.section.findFirst({ where: { isArchived: false }, select: { name: true } }))?.name || '';

    const sampleRow = [
      'Rahul Kumar',
      'C360-2026-001',
      '', // leave blank to auto-generate institutional email
      '9876543210',
      sampleDept,
      sampleClass,
      sampleSection,
      '1',
      '1',
      'Day Scholar',
      '',
      'Parent Name',
      '9876543200',
    ];

    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, sampleRow]);
      ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(h.length + 4, 16) }));
      XLSX.utils.book_append_sheet(wb, ws, 'Students Template');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="campus360-student-import-template.xlsx"');
      return res.status(200).send(buf);
    }

    const csv = [TEMPLATE_HEADERS.join(','), sampleRow.map((v) => `"${v}"`).join(',')].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="campus360-student-import-template.csv"');
    return res.status(200).send(csv);
  })
);

// POST /api/admin/students/bulk-preview — Parses & validates every row without inserting
router.post(
  '/bulk-preview',
  spreadsheetUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('Please upload a CSV or Excel (.xlsx) file.', 400);
    const parsed = parseSpreadsheetBuffer(req.file.buffer);
    const validated = await validateParsedRows(parsed);
    const summary = {
      total: validated.length,
      valid: validated.filter((r) => r.status === 'VALID').length,
      duplicate: validated.filter((r) => r.status === 'DUPLICATE').length,
      invalid: validated.filter((r) => r.status === 'INVALID').length,
    };
    return sendSuccess(res, { fileName: req.file.originalname, summary, rows: validated });
  })
);

// POST /api/admin/students/bulk-import — Imports valid rows safely per-row inside transactions
router.post(
  '/bulk-import',
  spreadsheetUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('Please upload a CSV or Excel (.xlsx) file.', 400);
    const parsed = parseSpreadsheetBuffer(req.file.buffer);
    const validated = await validateParsedRows(parsed);

    const academicYear =
      getDataMode() === 'demo-fallback'
        ? demoStore.platformSettings.find((s) => s.key === 'academic_year')?.value || '2026-27'
        : (await prisma.platformSetting.findUnique({ where: { key: 'academic_year' } }))?.value || '2026-27';

    let createdCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const failures: Array<{ rowNumber: number; studentId: string; fullName: string; reason: string }> = [];
    const credentials: Array<{
      rowNumber: number;
      fullName: string;
      studentId: string;
      email: string;
      initialPassword: string;
      departmentCode: string;
    }> = [];

    for (const row of validated) {
      if (row.status === 'DUPLICATE') {
        skippedCount += 1;
        failures.push({
          rowNumber: row.rowNumber,
          studentId: row.studentId,
          fullName: row.fullName,
          reason: row.errors.join(' '),
        });
        continue;
      }
      if (row.status === 'INVALID' || !row.resolvedDepartmentId) {
        failedCount += 1;
        failures.push({
          rowNumber: row.rowNumber,
          studentId: row.studentId,
          fullName: row.fullName,
          reason: row.errors.join(' '),
        });
        continue;
      }

      try {
        if (getDataMode() === 'demo-fallback') {
          const creds = await generateUniqueStudentCredentials(row.fullName, row.email || null);
          const passwordHash = await hashPassword(creds.initialPassword);
          const user = {
            id: demoStore.makeId('usr'),
            fullName: row.fullName,
            email: creds.email,
            phone: row.phone,
            role: 'STUDENT' as const,
            passwordHash,
            isActive: true,
            mustChangePassword: true,
            passwordChangedAt: null,
            createdAt: new Date().toISOString(),
          };
          demoStore.users.push(user);
          const sp = {
            id: demoStore.makeId('stu'),
            userId: user.id,
            studentId: row.studentId,
            rollNumber: row.studentId,
            departmentId: row.resolvedDepartmentId,
            year: row.year,
            semester: row.semester,
            hostelBlock: row.hostelBlock || 'Day Scholar',
            hostelRoom: row.hostelRoom || '—',
            guardianName: row.guardianName,
            guardianPhone: row.guardianPhone,
            bloodGroup: '',
            address: '',
          };
          demoStore.studentProfiles.push(sp);
          if (row.resolvedSectionId && row.resolvedClassId) {
            demoStore.enrollments.push({
              id: demoStore.makeId('enr'),
              studentProfileId: sp.id,
              classId: row.resolvedClassId,
              sectionId: row.resolvedSectionId,
              academicYear,
            });
          }
          createdCount += 1;
          credentials.push({
            rowNumber: row.rowNumber,
            fullName: row.fullName,
            studentId: row.studentId,
            email: creds.email,
            initialPassword: creds.initialPassword,
            departmentCode: row.resolvedDepartmentCode || row.departmentCode,
          });
        } else {
          // Generate unique credentials & bcrypt hash outside transaction to keep DB transactions fast
          const creds = await generateUniqueStudentCredentials(row.fullName, row.email || null);
          const passwordHash = await hashPassword(creds.initialPassword);
          const result = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
              data: {
                fullName: row.fullName,
                email: creds.email,
                phone: row.phone || null,
                role: 'STUDENT',
                passwordHash,
                isActive: true,
                mustChangePassword: true,
              },
            });
            const sp = await tx.studentProfile.create({
              data: {
                userId: user.id,
                studentId: row.studentId,
                rollNumber: row.studentId,
                departmentId: row.resolvedDepartmentId!,
                year: row.year,
                semester: row.semester,
                hostelBlock: row.hostelBlock || 'Day Scholar',
                hostelRoom: row.hostelRoom || '—',
                guardianName: row.guardianName || null,
                guardianPhone: row.guardianPhone || null,
              },
            });
            if (row.resolvedSectionId && row.resolvedClassId) {
              await tx.studentEnrollment.create({
                data: {
                  studentProfileId: sp.id,
                  classId: row.resolvedClassId,
                  sectionId: row.resolvedSectionId,
                  academicYear,
                },
              });
            }
            await tx.accountAuditLog.create({
              data: {
                actorUserId: req.user?.id || null,
                targetUserId: user.id,
                action: 'STUDENT_BULK_CREATED',
                details: `Bulk imported student ${row.studentId} (${creds.email})`,
              },
            });
            return creds;
          });
          createdCount += 1;
          credentials.push({
            rowNumber: row.rowNumber,
            fullName: row.fullName,
            studentId: row.studentId,
            email: result.email,
            initialPassword: result.initialPassword,
            departmentCode: row.resolvedDepartmentCode || row.departmentCode,
          });
        }
      } catch (err: any) {
        failedCount += 1;
        failures.push({
          rowNumber: row.rowNumber,
          studentId: row.studentId,
          fullName: row.fullName,
          reason: err?.code === 'P2002' ? 'Duplicate email or Student ID conflict.' : err?.message || 'Database insert error.',
        });
      }
    }

    return sendSuccess(
      res,
      {
        summary: {
          total: validated.length,
          created: createdCount,
          skipped: skippedCount,
          failed: failedCount,
        },
        failures,
        credentials, // Initial passwords returned ONCE for secure Admin download
      },
      {
        statusCode: createdCount > 0 ? 201 : 200,
        message: `Bulk import complete: ${createdCount} created, ${skippedCount} skipped, ${failedCount} failed.`,
      }
    );
  })
);

export default router;
