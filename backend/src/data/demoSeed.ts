// Fictional, clearly-labelled demo seed data shared by Prisma seed (backend/prisma/seed.ts)
// and the development demo-fallback store when DATABASE_URL is not configured.
// Do NOT place real personal information in this file.

export const demoDepartments = [
  {
    id: 'dept-cse',
    code: 'CSE',
    name: 'Computer Science & Engineering',
    description: 'Core computing, AI, systems, and software engineering programs.',
    building: 'Academic Block A',
    headName: 'Dr. Arvind Kulkarni',
    email: 'cse.hod@campus360.demo',
    phone: '+91-80-5550-1101',
  },
  {
    id: 'dept-ece',
    code: 'ECE',
    name: 'Electronics & Communication',
    description: 'VLSI, embedded systems, robotics, and signal processing.',
    building: 'Academic Block B',
    headName: 'Dr. Meera Subramanian',
    email: 'ece.hod@campus360.demo',
    phone: '+91-80-5550-1102',
  },
  {
    id: 'dept-eee',
    code: 'EEE',
    name: 'Electrical Engineering',
    description: 'Power systems, control engineering, and renewable energy labs.',
    building: 'Academic Block B',
    headName: 'Dr. Rajeshwar Rao',
    email: 'eee.hod@campus360.demo',
    phone: '+91-80-5550-1103',
  },
  {
    id: 'dept-me',
    code: 'ME',
    name: 'Mechanical Engineering',
    description: 'Thermodynamics, CAD/CAM, robotics, and manufacturing workshops.',
    building: 'Workshop & Block C',
    headName: 'Dr. Vikramaditya Sen',
    email: 'me.hod@campus360.demo',
    phone: '+91-80-5550-1104',
  },
  {
    id: 'dept-ce',
    code: 'CE',
    name: 'Civil Engineering',
    description: 'Structural design, surveying, environmental and geotechnical labs.',
    building: 'Academic Block C',
    headName: 'Dr. Ananya Deshmukh',
    email: 'ce.hod@campus360.demo',
    phone: '+91-80-5550-1105',
  },
  {
    id: 'dept-hostel',
    code: 'HST',
    name: 'Hostel & Residential Welfare',
    description: 'Student accommodation, mess management, and hostel maintenance.',
    building: 'Hostel Office',
    headName: 'Mr. Prakash Nair',
    email: 'hostel@campus360.demo',
    phone: '+91-80-5550-1201',
  },
  {
    id: 'dept-maint',
    code: 'MNT',
    name: 'Campus Maintenance & IT',
    description: 'Electrical, water/sanitation, network, and campus infrastructure team.',
    building: 'Admin Annex',
    headName: 'Ms. Kavita Menon',
    email: 'maintenance@campus360.demo',
    phone: '+91-80-5550-1202',
  },
];

export const demoClasses = [
  { id: 'cls-cse-3', name: 'B.Tech CSE - Year 3', year: 3, semester: 6, departmentId: 'dept-cse' },
  { id: 'cls-cse-2', name: 'B.Tech CSE - Year 2', year: 2, semester: 4, departmentId: 'dept-cse' },
  { id: 'cls-ece-3', name: 'B.Tech ECE - Year 3', year: 3, semester: 6, departmentId: 'dept-ece' },
  { id: 'cls-me-2', name: 'B.Tech ME - Year 2', year: 2, semester: 4, departmentId: 'dept-me' },
];

export const demoSections = [
  { id: 'sec-cse-3a', name: 'A', classId: 'cls-cse-3', room: 'A-301' },
  { id: 'sec-cse-3b', name: 'B', classId: 'cls-cse-3', room: 'A-302' },
  { id: 'sec-cse-2a', name: 'A', classId: 'cls-cse-2', room: 'A-201' },
  { id: 'sec-ece-3a', name: 'A', classId: 'cls-ece-3', room: 'B-304' },
  { id: 'sec-me-2a', name: 'A', classId: 'cls-me-2', room: 'C-202' },
];

export const demoSubjects = [
  { id: 'sub-cs601', code: 'CS601', name: 'Database Management Systems', credits: 4, semester: 6, departmentId: 'dept-cse', classId: 'cls-cse-3' },
  { id: 'sub-cs602', code: 'CS602', name: 'Operating Systems', credits: 4, semester: 6, departmentId: 'dept-cse', classId: 'cls-cse-3' },
  { id: 'sub-cs603', code: 'CS603', name: 'Computer Networks', credits: 3, semester: 6, departmentId: 'dept-cse', classId: 'cls-cse-3' },
  { id: 'sub-cs604', code: 'CS604', name: 'Software Engineering', credits: 3, semester: 6, departmentId: 'dept-cse', classId: 'cls-cse-3' },
  { id: 'sub-cs401', code: 'CS401', name: 'Data Structures & Algorithms', credits: 4, semester: 4, departmentId: 'dept-cse', classId: 'cls-cse-2' },
  { id: 'sub-ec601', code: 'EC601', name: 'Digital Signal Processing', credits: 4, semester: 6, departmentId: 'dept-ece', classId: 'cls-ece-3' },
  { id: 'sub-me401', code: 'ME401', name: 'Applied Thermodynamics', credits: 3, semester: 4, departmentId: 'dept-me', classId: 'cls-me-2' },
];

export const demoUsers = [
  // Students (aligned to Campus360_Initial_Login_Credentials.docx)
  { id: 'usr-stu-1', email: 'amar-student@gmail.com', fullName: 'Amar', role: 'STUDENT' as const, phone: '+91-98000-10001' },
  { id: 'usr-stu-2', email: 'manoj-student@gmail.com', fullName: 'Manoj', role: 'STUDENT' as const, phone: '+91-98000-10002' },
  { id: 'usr-stu-3', email: 'spandana-student@gmail.com', fullName: 'Spandana', role: 'STUDENT' as const, phone: '+91-98000-10003' },
  { id: 'usr-stu-4', email: 'kavya-student@gmail.com', fullName: 'Kavya', role: 'STUDENT' as const, phone: '+91-98000-10004' },
  { id: 'usr-stu-5', email: 'sameera-student@gmail.com', fullName: 'Sameera', role: 'STUDENT' as const, phone: '+91-98000-10005' },
  { id: 'usr-stu-6', email: 'jahnavi-student@gmail.com', fullName: 'Jahnavi', role: 'STUDENT' as const, phone: '+91-98000-10006' },
  // Teachers
  { id: 'usr-tch-1', email: 'dev-teacher@gmail.com', fullName: 'Dev', role: 'TEACHER' as const, phone: '+91-98000-20001' },
  { id: 'usr-tch-2', email: 'sree-teacher@gmail.com', fullName: 'Sree', role: 'TEACHER' as const, phone: '+91-98000-20002' },
  { id: 'usr-tch-3', email: 'vani-teacher@gmail.com', fullName: 'Vani', role: 'TEACHER' as const, phone: '+91-98000-20003' },
  // Admin
  { id: 'usr-adm-1', email: 'super-admin@gmail.com', fullName: 'Super Admin', role: 'ADMIN' as const, phone: '+91-98000-30001' },
  // Warden
  { id: 'usr-wrd-1', email: 'one-warden@gmail.com', fullName: 'Warden One', role: 'WARDEN' as const, phone: '+91-98000-40001' },
  // Security Guard
  { id: 'usr-grd-1', email: 'one-security@gmail.com', fullName: 'Security Officer One', role: 'SECURITY_GUARD' as const, phone: '+91-98000-50001' },
];

export const demoSecurityGuardProfiles = [
  { id: 'grd-1', userId: 'usr-grd-1', guardId: 'GRD-MAIN-01', badgeNumber: 'SG-104', gateLocation: 'Main Campus Gate', shift: 'Day Shift (06:00 – 18:00)' },
];

export const demoStudentProfiles = [
  { id: 'stu-1', userId: 'usr-stu-1', studentId: 'C360-CS-2301', rollNumber: '23CS001', departmentId: 'dept-cse', year: 3, semester: 6, hostelBlock: 'Block H-1 (Sunrise)', hostelRoom: '214', guardianName: 'Rajesh Sharma', guardianPhone: '+91-98000-90001', bloodGroup: 'O+', address: '12 Lakeview Road, Demo City' },
  { id: 'stu-2', userId: 'usr-stu-2', studentId: 'C360-CS-2302', rollNumber: '23CS002', departmentId: 'dept-cse', year: 3, semester: 6, hostelBlock: 'Block H-2 (Lotus)', hostelRoom: '108', guardianName: 'Nitin Patel', guardianPhone: '+91-98000-90002', bloodGroup: 'A+', address: '44 Green Park, Demo City' },
  { id: 'stu-3', userId: 'usr-stu-3', studentId: 'C360-CS-2303', rollNumber: '23CS003', departmentId: 'dept-cse', year: 3, semester: 6, hostelBlock: 'Block H-1 (Sunrise)', hostelRoom: '305', guardianName: 'Sandeep Verma', guardianPhone: '+91-98000-90003', bloodGroup: 'B+', address: '7 Maple Avenue, Demo City' },
  { id: 'stu-4', userId: 'usr-stu-4', studentId: 'C360-CS-2304', rollNumber: '23CS004', departmentId: 'dept-cse', year: 3, semester: 6, hostelBlock: 'Block H-2 (Lotus)', hostelRoom: '219', guardianName: 'Raman Iyer', guardianPhone: '+91-98000-90004', bloodGroup: 'AB+', address: '18 Temple Street, Demo City' },
  { id: 'stu-5', userId: 'usr-stu-5', studentId: 'C360-CS-2305', rollNumber: '23CS005', departmentId: 'dept-cse', year: 3, semester: 6, hostelBlock: 'Day Scholar', hostelRoom: '—', guardianName: 'Mohan Nair', guardianPhone: '+91-98000-90005', bloodGroup: 'O-', address: '90 Riverfront, Demo City' },
  { id: 'stu-6', userId: 'usr-stu-6', studentId: 'C360-EC-2301', rollNumber: '23EC001', departmentId: 'dept-ece', year: 3, semester: 6, hostelBlock: 'Block H-2 (Lotus)', hostelRoom: '312', guardianName: 'Subhash Roy', guardianPhone: '+91-98000-90006', bloodGroup: 'A-', address: '55 Hilltop Lane, Demo City' },
];

export const demoTeacherProfiles = [
  { id: 'tch-1', userId: 'usr-tch-1', employeeId: 'EMP-CSE-101', departmentId: 'dept-cse', designation: 'Professor & HOD', officeRoom: 'A-310', specialization: 'Distributed Systems & Databases' },
  { id: 'tch-2', userId: 'usr-tch-2', employeeId: 'EMP-CSE-102', departmentId: 'dept-cse', designation: 'Assistant Professor', officeRoom: 'A-314', specialization: 'Operating Systems & Computer Networks' },
  { id: 'tch-3', userId: 'usr-tch-3', employeeId: 'EMP-ECE-101', departmentId: 'dept-ece', designation: 'Professor & HOD', officeRoom: 'B-310', specialization: 'Signal Processing & Embedded AI' },
];

export const demoEnrollments = [
  { id: 'enr-1', studentProfileId: 'stu-1', classId: 'cls-cse-3', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'enr-2', studentProfileId: 'stu-2', classId: 'cls-cse-3', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'enr-3', studentProfileId: 'stu-3', classId: 'cls-cse-3', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'enr-4', studentProfileId: 'stu-4', classId: 'cls-cse-3', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'enr-5', studentProfileId: 'stu-5', classId: 'cls-cse-3', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'enr-6', studentProfileId: 'stu-6', classId: 'cls-ece-3', sectionId: 'sec-ece-3a', academicYear: '2026-27' },
];

export const demoTeacherAssignments = [
  { id: 'asg-1', teacherProfileId: 'tch-1', subjectId: 'sub-cs601', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'asg-2', teacherProfileId: 'tch-1', subjectId: 'sub-cs604', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'asg-3', teacherProfileId: 'tch-2', subjectId: 'sub-cs602', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'asg-4', teacherProfileId: 'tch-2', subjectId: 'sub-cs603', sectionId: 'sec-cse-3a', academicYear: '2026-27' },
  { id: 'asg-5', teacherProfileId: 'tch-3', subjectId: 'sub-ec601', sectionId: 'sec-ece-3a', academicYear: '2026-27' },
];

export const demoExaminations = [
  { id: 'exam-mid1', name: 'Mid-Semester Exam 1', examType: 'INTERNAL', academicYear: '2026-27', maxMarks: 50 },
  { id: 'exam-mid2', name: 'Mid-Semester Exam 2', examType: 'INTERNAL', academicYear: '2026-27', maxMarks: 50 },
  { id: 'exam-end', name: 'End-Semester Examination', examType: 'SEMESTER', academicYear: '2026-27', maxMarks: 100 },
];

const daysFromNow = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

export const demoExamSchedules = [
  { id: 'sch-1', examinationId: 'exam-end', examName: 'End-Semester Examination (Spring 2027)', departmentId: 'dept-cse', classId: 'cls-cse-3', subjectId: 'sub-cs601', examDate: daysFromNow(14), startTime: '09:30', endTime: '12:30', venue: 'Main Auditorium - Hall A', instructions: 'Carry student ID card and arrive 15 minutes early.', isPublished: true },
  { id: 'sch-2', examinationId: 'exam-end', examName: 'End-Semester Examination (Spring 2027)', departmentId: 'dept-cse', classId: 'cls-cse-3', subjectId: 'sub-cs602', examDate: daysFromNow(17), startTime: '09:30', endTime: '12:30', venue: 'Academic Block A - Room 301', instructions: 'No programmable calculators allowed.', isPublished: true },
  { id: 'sch-3', examinationId: 'exam-end', examName: 'End-Semester Examination (Spring 2027)', departmentId: 'dept-cse', classId: 'cls-cse-3', subjectId: 'sub-cs603', examDate: daysFromNow(20), startTime: '14:00', endTime: '17:00', venue: 'Academic Block A - Room 302', instructions: 'Bring blue/black ballpoint pens only.', isPublished: true },
  { id: 'sch-4', examinationId: 'exam-end', examName: 'End-Semester Examination (Spring 2027)', departmentId: 'dept-cse', classId: 'cls-cse-3', subjectId: 'sub-cs604', examDate: daysFromNow(23), startTime: '09:30', endTime: '12:30', venue: 'Academic Block B - Seminar Hall', instructions: 'Case study booklet will be provided.', isPublished: true },
  { id: 'sch-5', examinationId: 'exam-end', examName: 'End-Semester Examination (Spring 2027)', departmentId: 'dept-ece', classId: 'cls-ece-3', subjectId: 'sub-ec601', examDate: daysFromNow(15), startTime: '09:30', endTime: '12:30', venue: 'Academic Block B - Room 204', instructions: 'Scientific calculator permitted.', isPublished: true },
];

export const demoMarks = [
  { id: 'mrk-1', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-1', updatedById: 'tch-1', marksObtained: 44, maxMarks: 50, grade: 'A+', remarks: 'Strong SQL normalization & indexing work' },
  { id: 'mrk-2', examinationId: 'exam-mid1', subjectId: 'sub-cs602', studentProfileId: 'stu-1', updatedById: 'tch-2', marksObtained: 39, maxMarks: 50, grade: 'A', remarks: 'Good grasp of scheduling algorithms' },
  { id: 'mrk-3', examinationId: 'exam-mid1', subjectId: 'sub-cs603', studentProfileId: 'stu-1', updatedById: 'tch-2', marksObtained: 36, maxMarks: 50, grade: 'B+', remarks: 'Review subnetting problems' },
  { id: 'mrk-4', examinationId: 'exam-mid1', subjectId: 'sub-cs604', studentProfileId: 'stu-1', updatedById: 'tch-1', marksObtained: 42, maxMarks: 50, grade: 'A', remarks: 'Clear architecture diagramming' },
  { id: 'mrk-5', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-2', updatedById: 'tch-1', marksObtained: 47, maxMarks: 50, grade: 'O', remarks: 'Top scorer in section' },
  { id: 'mrk-6', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-3', updatedById: 'tch-1', marksObtained: 28, maxMarks: 50, grade: 'C', remarks: 'Needs extra practice on transactions' },
  { id: 'mrk-7', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-4', updatedById: 'tch-1', marksObtained: 41, maxMarks: 50, grade: 'A', remarks: 'Consistent performance' },
  { id: 'mrk-8', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-5', updatedById: 'tch-1', marksObtained: 33, maxMarks: 50, grade: 'B', remarks: 'Satisfactory' },
];

export const demoAttendanceSessions = [
  { id: 'ses-1', sessionCode: 'ATT-2026-101', teacherProfileId: 'tch-1', subjectId: 'sub-cs601', sectionId: 'sec-cse-3a', lectureTopic: 'BCNF & Lossless Join Decomposition', lectureDate: daysFromNow(-6), startedAt: daysFromNow(-6), closedAt: daysFromNow(-6), status: 'CLOSED' as const },
  { id: 'ses-2', sessionCode: 'ATT-2026-102', teacherProfileId: 'tch-1', subjectId: 'sub-cs601', sectionId: 'sec-cse-3a', lectureTopic: 'ACID Properties & Serializability', lectureDate: daysFromNow(-4), startedAt: daysFromNow(-4), closedAt: daysFromNow(-4), status: 'CLOSED' as const },
  { id: 'ses-3', sessionCode: 'ATT-2026-103', teacherProfileId: 'tch-1', subjectId: 'sub-cs601', sectionId: 'sec-cse-3a', lectureTopic: 'B+ Tree Indexing', lectureDate: daysFromNow(-2), startedAt: daysFromNow(-2), closedAt: daysFromNow(-2), status: 'CLOSED' as const },
  { id: 'ses-4', sessionCode: 'ATT-2026-104', teacherProfileId: 'tch-2', subjectId: 'sub-cs602', sectionId: 'sec-cse-3a', lectureTopic: 'Deadlock Detection & Avoidance', lectureDate: daysFromNow(-5), startedAt: daysFromNow(-5), closedAt: daysFromNow(-5), status: 'CLOSED' as const },
  { id: 'ses-5', sessionCode: 'ATT-2026-105', teacherProfileId: 'tch-2', subjectId: 'sub-cs602', sectionId: 'sec-cse-3a', lectureTopic: 'Virtual Memory & Page Replacement', lectureDate: daysFromNow(-3), startedAt: daysFromNow(-3), closedAt: daysFromNow(-3), status: 'CLOSED' as const },
  { id: 'ses-6', sessionCode: 'ATT-2026-106', teacherProfileId: 'tch-2', subjectId: 'sub-cs603', sectionId: 'sec-cse-3a', lectureTopic: 'TCP Congestion Control', lectureDate: daysFromNow(-2), startedAt: daysFromNow(-2), closedAt: daysFromNow(-2), status: 'CLOSED' as const },
  { id: 'ses-7', sessionCode: 'ATT-2026-107', teacherProfileId: 'tch-2', subjectId: 'sub-cs603', sectionId: 'sec-cse-3a', lectureTopic: 'Routing Protocols (OSPF & BGP)', lectureDate: daysFromNow(-1), startedAt: daysFromNow(-1), closedAt: daysFromNow(-1), status: 'CLOSED' as const },
  { id: 'ses-8', sessionCode: 'ATT-2026-108', teacherProfileId: 'tch-1', subjectId: 'sub-cs604', sectionId: 'sec-cse-3a', lectureTopic: 'Sprint Planning & Agile Estimation', lectureDate: daysFromNow(-1), startedAt: daysFromNow(-1), closedAt: daysFromNow(-1), status: 'CLOSED' as const },
];

export const demoAttendanceRecords = [
  // ses-1 (CS601)
  { id: 'ar-1', sessionId: 'ses-1', studentProfileId: 'stu-1', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-6), correctionReason: null },
  { id: 'ar-2', sessionId: 'ses-1', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-6), correctionReason: null },
  { id: 'ar-3', sessionId: 'ses-1', studentProfileId: 'stu-3', status: 'ABSENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-6), correctionReason: 'Did not attend lab session' },
  { id: 'ar-4', sessionId: 'ses-1', studentProfileId: 'stu-4', status: 'PRESENT' as const, source: 'INDIVIDUAL_QR' as const, markedAt: daysFromNow(-6), correctionReason: null },
  { id: 'ar-5', sessionId: 'ses-1', studentProfileId: 'stu-5', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-6), correctionReason: null },
  // ses-2 (CS601)
  { id: 'ar-6', sessionId: 'ses-2', studentProfileId: 'stu-1', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-4), correctionReason: null },
  { id: 'ar-7', sessionId: 'ses-2', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-4), correctionReason: null },
  { id: 'ar-8', sessionId: 'ses-2', studentProfileId: 'stu-3', status: 'PRESENT' as const, source: 'INDIVIDUAL_QR' as const, markedAt: daysFromNow(-4), correctionReason: null },
  { id: 'ar-9', sessionId: 'ses-2', studentProfileId: 'stu-4', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-4), correctionReason: null },
  { id: 'ar-10', sessionId: 'ses-2', studentProfileId: 'stu-5', status: 'ABSENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-4), correctionReason: 'Absent at roll call' },
  // ses-3 (CS601)
  { id: 'ar-11', sessionId: 'ses-3', studentProfileId: 'stu-1', status: 'PRESENT' as const, source: 'INDIVIDUAL_QR' as const, markedAt: daysFromNow(-2), correctionReason: null },
  { id: 'ar-12', sessionId: 'ses-3', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-2), correctionReason: null },
  { id: 'ar-13', sessionId: 'ses-3', studentProfileId: 'stu-3', status: 'ABSENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-2), correctionReason: 'Medical leave' },
  { id: 'ar-14', sessionId: 'ses-3', studentProfileId: 'stu-4', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-2), correctionReason: null },
  { id: 'ar-15', sessionId: 'ses-3', studentProfileId: 'stu-5', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-2), correctionReason: null },
  // ses-4 (CS602)
  { id: 'ar-16', sessionId: 'ses-4', studentProfileId: 'stu-1', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-5), correctionReason: null },
  { id: 'ar-17', sessionId: 'ses-4', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-5), correctionReason: null },
  { id: 'ar-18', sessionId: 'ses-4', studentProfileId: 'stu-3', status: 'ABSENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-5), correctionReason: 'Absent' },
  { id: 'ar-19', sessionId: 'ses-4', studentProfileId: 'stu-4', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-5), correctionReason: null },
  // ses-5 (CS602)
  { id: 'ar-20', sessionId: 'ses-5', studentProfileId: 'stu-1', status: 'ABSENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-3), correctionReason: 'Attended placement workshop' },
  { id: 'ar-21', sessionId: 'ses-5', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-3), correctionReason: null },
  // ses-6 (CS603)
  { id: 'ar-22', sessionId: 'ses-6', studentProfileId: 'stu-1', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-2), correctionReason: null },
  { id: 'ar-23', sessionId: 'ses-6', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-2), correctionReason: null },
  // ses-7 (CS603) - Aarav absent -> 50% shortage warning on CS603!
  { id: 'ar-24', sessionId: 'ses-7', studentProfileId: 'stu-1', status: 'ABSENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-1), correctionReason: 'Not present during verification' },
  { id: 'ar-25', sessionId: 'ses-7', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-1), correctionReason: null },
  // ses-8 (CS604)
  { id: 'ar-26', sessionId: 'ses-8', studentProfileId: 'stu-1', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-1), correctionReason: null },
  { id: 'ar-27', sessionId: 'ses-8', studentProfileId: 'stu-2', status: 'PRESENT' as const, source: 'REGULAR_QR' as const, markedAt: daysFromNow(-1), correctionReason: null },
  { id: 'ar-28', sessionId: 'ses-8', studentProfileId: 'stu-3', status: 'PRESENT' as const, source: 'FACULTY_CORRECTED' as const, markedAt: daysFromNow(-1), correctionReason: 'Verified lab entry sheet after camera issue' },
];

export const demoAttendanceAudits = [
  {
    id: 'aud-1',
    sessionId: 'ses-8',
    attendanceRecordId: 'ar-28',
    actorUserId: 'usr-tch-1',
    previousStatus: 'ABSENT' as const,
    newStatus: 'PRESENT' as const,
    reason: 'Verified lab entry sheet after camera issue',
    createdAt: daysFromNow(-1),
  },
  {
    id: 'aud-2',
    sessionId: 'ses-5',
    attendanceRecordId: 'ar-20',
    actorUserId: 'usr-tch-2',
    previousStatus: 'PRESENT' as const,
    newStatus: 'ABSENT' as const,
    reason: 'Corrected after verifying workshop roster discrepancy',
    createdAt: daysFromNow(-3),
  },
];

const hoursFromNow = (hours: number) => {
  const d = new Date();
  d.setHours(d.getHours() + hours);
  return d.toISOString();
};

export const demoOutpasses = [
  {
    id: 'op-1',
    outpassCode: 'OP-2026-0041',
    studentProfileId: 'stu-1',
    reason: 'Weekend family visit',
    destination: 'Home — Demo City South',
    departureAt: daysFromNow(2),
    expectedReturnAt: daysFromNow(4),
    exitedAt: null,
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Will return by Sunday evening before 7 PM.',
    status: 'PENDING' as const,
    verificationToken: null,
    createdAt: daysFromNow(0),
  },
  {
    id: 'op-2',
    outpassCode: 'OP-2026-0038',
    studentProfileId: 'stu-1',
    reason: 'Dental checkup appointment',
    destination: 'City Dental Care, MG Road',
    departureAt: hoursFromNow(-1),
    expectedReturnAt: hoursFromNow(5),
    exitedAt: null,
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Approved for afternoon slot — ready for main gate exit scan.',
    status: 'APPROVED' as const,
    verificationToken: 'opv_demo_token_0038_verified_ready',
    createdAt: hoursFromNow(-2),
  },
  {
    id: 'op-3',
    outpassCode: 'OP-2026-0042',
    studentProfileId: 'stu-2',
    reason: 'Inter-college hackathon participation',
    destination: 'TechHub Convention Center',
    departureAt: daysFromNow(1),
    expectedReturnAt: daysFromNow(2),
    exitedAt: null,
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Team lead letter submitted to department.',
    status: 'PENDING' as const,
    verificationToken: null,
    createdAt: daysFromNow(0),
  },
  {
    id: 'op-4',
    outpassCode: 'OP-2026-0035',
    studentProfileId: 'stu-3',
    reason: 'Attending cousin wedding',
    destination: 'Oakwood Residency',
    departureAt: daysFromNow(-5),
    expectedReturnAt: daysFromNow(-4),
    exitedAt: null,
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Missing attendance threshold and no guardian confirmation call.',
    status: 'REJECTED' as const,
    verificationToken: null,
    createdAt: daysFromNow(-6),
  },
  {
    id: 'op-5',
    outpassCode: 'OP-2026-0043',
    studentProfileId: 'stu-6',
    reason: 'Passport renewal slot',
    destination: 'Regional Passport Seva Kendra',
    departureAt: daysFromNow(3),
    expectedReturnAt: daysFromNow(3),
    exitedAt: null,
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Appointment confirmed for 11:00 AM.',
    status: 'PENDING' as const,
    verificationToken: null,
    createdAt: daysFromNow(0),
  },
  {
    id: 'op-6',
    outpassCode: 'OP-2026-0044',
    studentProfileId: 'stu-4',
    reason: 'Purchasing project hardware components',
    destination: 'SP Road Electronics Market',
    departureAt: hoursFromNow(-3),
    expectedReturnAt: hoursFromNow(3),
    exitedAt: hoursFromNow(-2),
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Approved by Warden — exit verified at Main Gate, awaiting return.',
    status: 'APPROVED' as const,
    verificationToken: 'opv_demo_token_0044_exited_active',
    createdAt: hoursFromNow(-4),
  },
  {
    id: 'op-7',
    outpassCode: 'OP-2026-0030',
    studentProfileId: 'stu-2',
    reason: 'Bank KYC update',
    destination: 'State Bank Branch, Station Road',
    departureAt: daysFromNow(-2),
    expectedReturnAt: daysFromNow(-2),
    exitedAt: daysFromNow(-2),
    returnedAt: daysFromNow(-2),
    actualReturnAt: daysFromNow(-2),
    remarks: 'Completed round trip.',
    status: 'COMPLETED' as const,
    verificationToken: 'opv_demo_token_0030_completed',
    createdAt: daysFromNow(-3),
  },
  {
    id: 'op-8',
    outpassCode: 'OP-2026-0029',
    studentProfileId: 'stu-5',
    reason: 'Medical lab test',
    destination: 'Apollo Diagnostics',
    departureAt: daysFromNow(-4),
    expectedReturnAt: daysFromNow(-3),
    exitedAt: null,
    returnedAt: null,
    actualReturnAt: null,
    remarks: 'Window expired without exit scan.',
    status: 'APPROVED' as const,
    verificationToken: 'opv_demo_token_0029_expired',
    createdAt: daysFromNow(-4),
  },
];

export const demoOutpassApprovals = [
  { id: 'opa-1', outpassRequestId: 'op-2', approverUserId: 'usr-wrd-1', decision: 'APPROVED' as const, remarks: 'Verified appointment slip. Return before 6:00 PM.', decidedAt: hoursFromNow(-2) },
  { id: 'opa-2', outpassRequestId: 'op-4', approverUserId: 'usr-wrd-1', decision: 'REJECTED' as const, remarks: 'Guardian confirmation pending and attendance is below 75%.', decidedAt: daysFromNow(-5) },
  { id: 'opa-3', outpassRequestId: 'op-6', approverUserId: 'usr-wrd-1', decision: 'APPROVED' as const, remarks: 'Approved for academic project purchase.', decidedAt: hoursFromNow(-4) },
  { id: 'opa-4', outpassRequestId: 'op-7', approverUserId: 'usr-wrd-1', decision: 'APPROVED' as const, remarks: 'Approved.', decidedAt: daysFromNow(-3) },
  { id: 'opa-5', outpassRequestId: 'op-8', approverUserId: 'usr-wrd-1', decision: 'APPROVED' as const, remarks: 'Approved earlier.', decidedAt: daysFromNow(-4) },
];

export const demoOutpassVerifications = [
  {
    id: 'opver-1',
    outpassRequestId: 'op-6',
    studentProfileId: 'stu-4',
    securityGuardProfileId: 'grd-1',
    verifiedByUserId: 'usr-grd-1',
    verificationType: 'EXIT' as const,
    verificationStatus: 'VALID' as const,
    notes: 'Verified student ID and approved QR at Main Gate.',
    verifiedAt: hoursFromNow(-2),
    createdAt: hoursFromNow(-2),
  },
  {
    id: 'opver-2',
    outpassRequestId: 'op-7',
    studentProfileId: 'stu-2',
    securityGuardProfileId: 'grd-1',
    verifiedByUserId: 'usr-grd-1',
    verificationType: 'EXIT' as const,
    verificationStatus: 'VALID' as const,
    notes: 'Departed on schedule.',
    verifiedAt: daysFromNow(-2),
    createdAt: daysFromNow(-2),
  },
  {
    id: 'opver-3',
    outpassRequestId: 'op-7',
    studentProfileId: 'stu-2',
    securityGuardProfileId: 'grd-1',
    verifiedByUserId: 'usr-grd-1',
    verificationType: 'RETURN' as const,
    verificationStatus: 'VALID' as const,
    notes: 'Returned via Main Campus Gate.',
    verifiedAt: daysFromNow(-2),
    createdAt: daysFromNow(-2),
  },
];

export const demoComplaints = [
  {
    id: 'cmp-1',
    complaintCode: 'CMP-2026-0112',
    studentProfileId: 'stu-1',
    title: 'Ceiling fan making rattling noise in Room 214',
    description: 'The ceiling fan in Hostel Block H-1 Room 214 wobbles loudly at medium and high speed.',
    category: 'ELECTRICAL' as const,
    location: 'Hostel Block H-1, Room 214',
    status: 'IN_PROGRESS' as const,
    rejectionReason: null,
    resolutionNotes: 'Electrician scheduled to replace bearing assembly.',
    assignedDepartmentId: 'dept-hostel',
    submittedAt: daysFromNow(-2),
    resolvedAt: null,
    updates: [
      { id: 'cu-1', actorName: 'Aarav Sharma', actorRole: 'STUDENT', status: 'SUBMITTED' as const, message: 'Complaint registered with room details.', createdAt: daysFromNow(-2) },
      { id: 'cu-2', actorName: 'Dr. Suresh Bhatia', actorRole: 'ADMIN', status: 'ASSIGNED' as const, message: 'Assigned to Hostel & Residential Welfare.', createdAt: daysFromNow(-1) },
      { id: 'cu-3', actorName: 'Mr. Prakash Nair', actorRole: 'WARDEN', status: 'IN_PROGRESS' as const, message: 'Maintenance technician inspected the fan; replacement scheduled today.', createdAt: daysFromNow(0) },
    ],
  },
  {
    id: 'cmp-2',
    complaintCode: 'CMP-2026-0115',
    studentProfileId: 'stu-2',
    title: 'Wi-Fi dropping frequently on 2nd floor of Block H-2',
    description: 'Access point near rooms 215-225 disconnects every 10 minutes during evening study hours.',
    category: 'INTERNET_NETWORK' as const,
    location: 'Hostel Block H-2, 2nd Floor',
    status: 'ASSIGNED' as const,
    rejectionReason: null,
    resolutionNotes: null,
    assignedDepartmentId: 'dept-maint',
    submittedAt: daysFromNow(-1),
    resolvedAt: null,
    updates: [
      { id: 'cu-4', actorName: 'Diya Patel', actorRole: 'STUDENT', status: 'SUBMITTED' as const, message: 'Submitted network disruption report.', createdAt: daysFromNow(-1) },
      { id: 'cu-5', actorName: 'Dr. Suresh Bhatia', actorRole: 'ADMIN', status: 'ASSIGNED' as const, message: 'Assigned to Campus Maintenance & IT network team.', createdAt: daysFromNow(0) },
    ],
  },
  {
    id: 'cmp-3',
    complaintCode: 'CMP-2026-0118',
    studentProfileId: 'stu-3',
    title: 'Water cooler filter needs replacement near A-301',
    description: 'Drinking water flow on the 3rd floor of Academic Block A is very slow and indicator light is blinking.',
    category: 'WATER_SANITATION' as const,
    location: 'Academic Block A, 3rd Floor Corridor',
    status: 'PENDING' as const,
    rejectionReason: null,
    resolutionNotes: null,
    assignedDepartmentId: null,
    submittedAt: daysFromNow(0),
    resolvedAt: null,
    updates: [
      { id: 'cu-6', actorName: 'Rohan Verma', actorRole: 'STUDENT', status: 'SUBMITTED' as const, message: 'Submitted maintenance request.', createdAt: daysFromNow(0) },
    ],
  },
  {
    id: 'cmp-4',
    complaintCode: 'CMP-2026-0104',
    studentProfileId: 'stu-1',
    title: 'Projector HDMI cable faulty in A-301',
    description: 'Display flickers to green tint during lectures.',
    category: 'CLASSROOM' as const,
    location: 'Academic Block A, Room 301',
    status: 'RESOLVED' as const,
    rejectionReason: null,
    resolutionNotes: 'Replaced 10m HDMI cable and verified projection with faculty laptop.',
    assignedDepartmentId: 'dept-maint',
    submittedAt: daysFromNow(-7),
    resolvedAt: daysFromNow(-5),
    updates: [
      { id: 'cu-7', actorName: 'Aarav Sharma', actorRole: 'STUDENT', status: 'SUBMITTED' as const, message: 'Reported faulty projector cable.', createdAt: daysFromNow(-7) },
      { id: 'cu-8', actorName: 'Dr. Suresh Bhatia', actorRole: 'ADMIN', status: 'RESOLVED' as const, message: 'Cable replaced and tested successfully.', createdAt: daysFromNow(-5) },
    ],
  },
  {
    id: 'cmp-5',
    complaintCode: 'CMP-2026-0119',
    studentProfileId: 'stu-4',
    title: 'Hostel mess dinner queue congestion',
    description: 'Only one serving counter is open between 8:00 PM and 8:30 PM causing 25+ minute delays.',
    category: 'HOSTEL' as const,
    location: 'Hostel Block H-2 Dining Hall',
    status: 'SUBMITTED' as const,
    rejectionReason: null,
    resolutionNotes: null,
    assignedDepartmentId: 'dept-hostel',
    submittedAt: daysFromNow(0),
    resolvedAt: null,
    updates: [
      { id: 'cu-9', actorName: 'Sneha Iyer', actorRole: 'STUDENT', status: 'SUBMITTED' as const, message: 'Requested additional serving counter during peak hours.', createdAt: daysFromNow(0) },
    ],
  },
];

export const demoEvents = [
  {
    id: 'evt-1',
    title: 'Campus360 Annual Tech Fest — Innovate 2027',
    description: 'A two-day flagship technology festival featuring coding sprints, robotics arena, AI showcases, and keynote talks from industry leaders.',
    posterUrl: '/images/campus-hero.jpg',
    eventDate: daysFromNow(6),
    startTime: '09:30',
    endTime: '17:30',
    venue: 'Main Auditorium & Quadrangle',
    organizer: 'CSE & Innovation Cell',
    category: 'Technology',
    registrationInfo: 'Open to all undergraduate & postgraduate students. Team size 1–4.',
    registrationDeadline: daysFromNow(4),
    maxParticipants: 300,
    status: 'PUBLISHED' as const,
  },
  {
    id: 'evt-2',
    title: 'Cloud Architecture & DevOps Hands-On Workshop',
    description: 'Practical lab session covering containerization, CI/CD pipelines, PostgreSQL deployment, and monitoring.',
    posterUrl: null,
    eventDate: daysFromNow(10),
    startTime: '14:00',
    endTime: '16:30',
    venue: 'Academic Block A — Lab 204',
    organizer: 'ACM Student Chapter',
    category: 'Workshop',
    registrationInfo: 'Bring your own laptop with Docker optional.',
    registrationDeadline: daysFromNow(8),
    maxParticipants: 80,
    status: 'PUBLISHED' as const,
  },
  {
    id: 'evt-3',
    title: 'Inter-Department Cricket & Badminton Cup',
    description: 'Annual knockout tournament uniting all engineering departments and hostel blocks on the central sports complex.',
    posterUrl: null,
    eventDate: daysFromNow(13),
    startTime: '07:00',
    endTime: '18:00',
    venue: 'Central Sports Ground',
    organizer: 'Sports Department',
    category: 'Sports',
    registrationInfo: 'Register individually or through your department sports rep.',
    registrationDeadline: daysFromNow(9),
    maxParticipants: 160,
    status: 'PUBLISHED' as const,
  },
  {
    id: 'evt-4',
    title: 'Career Readiness & Mock Interview Drive',
    description: 'One-on-one technical and HR mock interviews conducted by alumni mentors from leading software and core engineering firms.',
    posterUrl: null,
    eventDate: daysFromNow(18),
    startTime: '10:00',
    endTime: '16:00',
    venue: 'Training & Placement Cell',
    organizer: 'Training & Placement Office',
    category: 'Placement',
    registrationInfo: 'Upload updated resume before arriving at the venue.',
    registrationDeadline: daysFromNow(15),
    maxParticipants: 120,
    status: 'PUBLISHED' as const,
  },
];

export const demoEventRegistrations = [
  { id: 'ereg-1', eventId: 'evt-1', userId: 'usr-stu-1', status: 'REGISTERED' as const, registeredAt: daysFromNow(-1) },
  { id: 'ereg-2', eventId: 'evt-1', userId: 'usr-stu-2', status: 'REGISTERED' as const, registeredAt: daysFromNow(-1) },
  { id: 'ereg-3', eventId: 'evt-2', userId: 'usr-stu-2', status: 'REGISTERED' as const, registeredAt: daysFromNow(0) },
];

export const demoAnnouncements = [
  {
    id: 'ann-1',
    title: 'Emergency Water Maintenance in Hostels H-1 & H-2',
    description: 'Overhead tank cleaning is scheduled tomorrow from 10:00 AM to 1:00 PM. Water supply will be temporarily suspended during this window. Please store sufficient water in advance.',
    category: 'EMERGENCY' as const,
    priority: 'URGENT' as const,
    departmentId: 'dept-hostel',
    issuingBody: 'Hostel & Residential Welfare Office',
    targetRoles: ['STUDENT', 'WARDEN', 'ADMIN'] as const,
    publishedAt: daysFromNow(0),
  },
  {
    id: 'ann-2',
    title: 'End-Semester Examination Timetable Published',
    description: 'The final schedule for Spring 2027 End-Semester Examinations is now live in the Exam Schedules module. Report any clash to the Examination Cell within 3 working days.',
    category: 'EXAMINATION' as const,
    priority: 'IMPORTANT' as const,
    departmentId: 'dept-cse',
    issuingBody: 'Examination Cell',
    targetRoles: ['STUDENT', 'TEACHER', 'ADMIN'] as const,
    publishedAt: daysFromNow(-1),
  },
  {
    id: 'ann-3',
    title: 'Extended Library Hours During Exam Preparation',
    description: 'Central Library reading halls will remain open until 11:30 PM from Monday through Saturday starting next week. Night shuttle buses will operate every 45 minutes.',
    category: 'ACADEMIC' as const,
    priority: 'NORMAL' as const,
    departmentId: null,
    issuingBody: 'Central Library',
    targetRoles: ['STUDENT', 'TEACHER'] as const,
    publishedAt: daysFromNow(-2),
  },
  {
    id: 'ann-4',
    title: 'Summer Internship Pre-Placement Talk — NovaCore Systems',
    description: 'Final and pre-final year students across CSE, ECE, and EEE are invited to attend the pre-placement briefing at Main Auditorium this Friday at 3:00 PM.',
    category: 'PLACEMENT' as const,
    priority: 'IMPORTANT' as const,
    departmentId: 'dept-cse',
    issuingBody: 'Training & Placement Cell',
    targetRoles: ['STUDENT', 'TEACHER', 'ADMIN'] as const,
    publishedAt: daysFromNow(-3),
  },
  {
    id: 'ann-5',
    title: 'Hostel Biometric Entry Curfew Reminder',
    description: 'Residents returning on approved outpasses after 8:30 PM must present their digital outpass QR code at the main security gate for verification.',
    category: 'HOSTEL' as const,
    priority: 'NORMAL' as const,
    departmentId: 'dept-hostel',
    issuingBody: 'Chief Warden Office',
    targetRoles: ['STUDENT', 'WARDEN'] as const,
    publishedAt: daysFromNow(-4),
  },
];

// Clearly labelled fictional demo campus coordinates centered on a sample campus layout
export const demoCampusBuildings = [
  { id: 'bld-admin', name: 'Administration Building', code: 'ADM', description: 'Principal office, administrative wing, accounts, admissions, and examination cell.', latitude: 14.33571, longitude: 78.53841, category: 'Administration', floors: 3 },
  { id: 'bld-a', name: 'Academic Block A', code: 'BLK-A', description: 'Computer Science & Engineering classrooms, computing labs, and faculty cabins.', latitude: 14.33661, longitude: 78.53941, category: 'Academic', floors: 4 },
  { id: 'bld-b', name: 'Academic Block B', code: 'BLK-B', description: 'Electronics, Electrical departments, seminar hall, and hardware labs.', latitude: 14.33681, longitude: 78.53741, category: 'Academic', floors: 4 },
  { id: 'bld-c', name: 'Academic Block C', code: 'BLK-C', description: 'Mechanical & Civil engineering studios and central workshop.', latitude: 14.33521, longitude: 78.53691, category: 'Academic', floors: 3 },
  { id: 'bld-lib', name: 'Central Library', code: 'LIB', description: 'Three-story digital library, reading rooms, and journal archive.', latitude: 14.33601, longitude: 78.53971, category: 'Library', floors: 3 },
  { id: 'bld-aud', name: 'Main Auditorium', code: 'AUD', description: '800-seat auditorium for convocations, fests, and keynote lectures.', latitude: 14.33631, longitude: 78.53821, category: 'Auditorium', floors: 2 },
  { id: 'bld-h1', name: 'Hostel Block H-1 (Sunrise)', code: 'H-1', description: 'Student residential hostel with common room and Wi-Fi.', latitude: 14.33431, longitude: 78.53991, category: 'Hostel', floors: 4 },
  { id: 'bld-h2', name: 'Hostel Block H-2 (Lotus)', code: 'H-2', description: 'Student residential hostel with dining hall and study lounge.', latitude: 14.33401, longitude: 78.53811, category: 'Hostel', floors: 4 },
  { id: 'bld-canteen', name: 'Central Canteen & Food Court', code: 'CNT', description: 'Multi-cuisine student cafeteria and juice bar.', latitude: 14.33501, longitude: 78.53891, category: 'Canteen', floors: 1 },
  { id: 'bld-sports', name: 'Sports Complex & Ground', code: 'SPT', description: 'Cricket ground, basketball courts, badminton arena, and gym.', latitude: 14.33461, longitude: 78.53621, category: 'Sports', floors: 1 },
];

export const demoCampusLocations = [
  { id: 'loc-1', name: 'CSE Department & Labs', category: 'Department', buildingId: 'bld-a', building: 'Academic Block A', floor: '3rd Floor', description: 'Main CSE HOD cabin, smart classrooms A-301 to A-306, and DBMS/Networks labs.', landmarks: 'Opposite Main Auditorium plaza', facilities: ['Wi-Fi', 'Smart Boards', 'AC Labs', 'Elevator'], latitude: 14.33661, longitude: 78.53941, routeHint: 'From Main Gate → Walk straight past Administration Building → Turn right into Block A courtyard (3 min walk).' },
  { id: 'loc-2', name: 'ECE & EEE Department Wing', category: 'Department', buildingId: 'bld-b', building: 'Academic Block B', floor: '2nd & 3rd Floor', description: 'Electronics, VLSI, Embedded Systems, and Power Engineering laboratories.', landmarks: 'West of Main Auditorium', facilities: ['Oscilloscope Lab', 'Seminar Hall', 'Elevator'], latitude: 14.33681, longitude: 78.53741, routeHint: 'From Main Gate → Follow west pathway past Auditorium → Enter Block B main lobby (4 min walk).' },
  { id: 'loc-3', name: 'Central Library', category: 'Library', buildingId: 'bld-lib', building: 'Central Library', floor: 'Ground – 2nd Floor', description: '65,000+ volumes, digital journals, quiet study zones, and printing kiosk.', landmarks: 'Next to Academic Block A', facilities: ['Reading Hall', 'E-Resources', 'Wi-Fi', 'Quiet Zone'], latitude: 14.33601, longitude: 78.53971, routeHint: 'From Admin Building → Walk east along the shaded lawn walkway (2 min walk).' },
  { id: 'loc-4', name: 'Administration & Exam Cell', category: 'Administration', buildingId: 'bld-admin', building: 'Administration Building', floor: 'Ground & 1st Floor', description: 'Principal Office, Admissions, Accounts, Registrar, and Examination Cell.', landmarks: 'Directly facing the Main Gate fountain', facilities: ['Help Desk', 'Waiting Lounge', 'Ramp Access'], latitude: 14.33571, longitude: 78.53841, routeHint: 'Directly ahead from Main Gate entrance (1 min walk).' },
  { id: 'loc-5', name: 'Main Auditorium', category: 'Auditorium', buildingId: 'bld-aud', building: 'Main Auditorium', floor: 'Ground Floor', description: 'Central venue for Campus360 Tech Fest, cultural programs, and seminars.', landmarks: 'Center of campus quadrangle', facilities: ['800 Seats', 'Surround Audio', 'Projection', 'AC'], latitude: 14.33631, longitude: 78.53821, routeHint: 'From Admin Building → Head north across the central quadrangle (1.5 min walk).' },
  { id: 'loc-6', name: 'Hostel Block H-1 (Sunrise)', category: 'Hostel', buildingId: 'bld-h1', building: 'Hostel Block H-1 (Sunrise)', floor: 'Ground – 3rd Floor', description: 'Residential block with 24/7 security, laundry room, and recreation lounge.', landmarks: 'South-east residential avenue', facilities: ['Wi-Fi', 'Water Cooler', 'Common Room', 'Security Desk'], latitude: 14.33431, longitude: 78.53991, routeHint: 'From Canteen → Take the south-east avenue toward the residential gate (3 min walk).' },
  { id: 'loc-7', name: 'Hostel Block H-2 (Lotus)', category: 'Hostel', buildingId: 'bld-h2', building: 'Hostel Block H-2 (Lotus)', floor: 'Ground – 3rd Floor', description: 'Residential hostel featuring dining hall, reading lounge, and backup power.', landmarks: 'South-west residential avenue', facilities: ['Dining Hall', 'Wi-Fi', 'Gym Room', 'Security Desk'], latitude: 14.33401, longitude: 78.53811, routeHint: 'From Canteen → Walk south along the palm walkway (3 min walk).' },
  { id: 'loc-8', name: 'Central Canteen & Food Court', category: 'Canteen', buildingId: 'bld-canteen', building: 'Central Canteen', floor: 'Ground Floor', description: 'Hygienic student cafeteria offering meals, snacks, tea, and bakery items.', landmarks: 'Between academic blocks and hostels', facilities: ['Outdoor Seating', 'Digital Pay', 'RO Water'], latitude: 14.33501, longitude: 78.53891, routeHint: 'From Admin Building → Walk south behind the fountain plaza (2 min walk).' },
  { id: 'loc-9', name: 'Medical Room & Health Center', category: 'Medical', buildingId: 'bld-admin', building: 'Admin Annex', floor: 'Ground Floor', description: 'On-campus first aid, resident nurse, visiting physician, and ambulance dispatch.', landmarks: 'East entrance of Administration Building', facilities: ['First Aid', '24/7 Emergency', 'Pharmacy Basic', 'Ambulance'], latitude: 14.33551, longitude: 78.53891, routeHint: 'From Main Gate → Keep right along the Admin Annex ramp (1.5 min walk).' },
  { id: 'loc-10', name: 'Sports Complex & Cricket Ground', category: 'Sports', buildingId: 'bld-sports', building: 'Sports Complex', floor: 'Ground Floor', description: 'Full-size cricket/football field, indoor badminton hall, and fitness center.', landmarks: 'West perimeter next to Block C', facilities: ['Badminton', 'Basketball', 'Cricket Ground', 'Fitness Center'], latitude: 14.33461, longitude: 78.53621, routeHint: 'From Block C → Take the paved west lane straight to the stadium gate (3 min walk).' },
  { id: 'loc-11', name: 'Mechanical Workshop & CAD Lab', category: 'Laboratory', buildingId: 'bld-c', building: 'Academic Block C', floor: 'Ground Floor', description: 'CNC machining, fabrication bay, and CAD/CAM simulation workstations.', landmarks: 'Behind Academic Block B', facilities: ['CNC Bay', 'CAD Systems', 'Safety Gear'], latitude: 14.33521, longitude: 78.53691, routeHint: 'From Block B → Head south along the covered corridor (2 min walk).' },
  { id: 'loc-12', name: 'Student & Visitor Parking', category: 'Parking', buildingId: 'bld-admin', building: 'Main Gate West', floor: 'Open Lot', description: 'Dedicated two-wheeler and four-wheeler parking with CCTV coverage.', landmarks: 'West of Main Gate', facilities: ['CCTV', 'EV Charging', 'Covered Shed'], latitude: 14.33581, longitude: 78.53721, routeHint: 'Immediately left upon entering through the Main Gate (1 min walk).' },
];

export const demoCampusServices = [
  { id: 'srv-1', name: 'Central Library', category: 'Library', location: 'Central Library Building, Ground–2nd Floor', contactName: 'Ms. Sunita Rao (Chief Librarian)', phone: '+91-80-5550-2101', email: 'library@campus360.demo', workingHours: 'Mon–Sat: 8:00 AM – 9:30 PM (Extended till 11:30 PM during exams)', facilities: ['65,000+ Books', 'Digital Journals', 'Reading Halls', 'Printing & Scanning', 'Quiet Study Pods'], description: 'Unified lending, reference, and digital journal access for all students and faculty.', latitude: 14.33601, longitude: 78.53971 },
  { id: 'srv-2', name: 'Hostel Office & Mess Services', category: 'Hostel', location: 'Hostel Block H-1 Ground Floor Office', contactName: 'Mr. Prakash Nair (Chief Warden)', phone: '+91-80-5550-2102', email: 'hostel@campus360.demo', workingHours: 'Mon–Sat: 9:00 AM – 6:00 PM (Warden Desk 24/7)', facilities: ['Room Allocation', 'Outpass Desk', 'Dining Halls', 'Laundry Room', 'Wi-Fi Support'], description: 'Handles residential accommodations, outpass verification, mess schedules, and hostel welfare.', latitude: 14.33431, longitude: 78.53991 },
  { id: 'srv-3', name: 'Campus Transport & Shuttle', category: 'Transport', location: 'Transport Office, Near Main Gate Parking', contactName: 'Mr. Deepak Shetty (Transport Officer)', phone: '+91-80-5550-2103', email: 'transport@campus360.demo', workingHours: 'Mon–Sat: 7:00 AM – 8:00 PM (Night shuttle during exams)', facilities: ['12 City Bus Routes', 'EV Campus Shuttle', 'Monthly Bus Pass', 'GPS Status Board'], description: 'Scheduled daily bus routes connecting major city points plus intra-campus shuttles.', latitude: 14.33581, longitude: 78.53721 },
  { id: 'srv-4', name: 'Medical Room & Health Center', category: 'Medical', location: 'Admin Annex, Ground Floor East', contactName: 'Dr. Rekha Menon', phone: '+91-80-5550-2104', email: 'medical@campus360.demo', workingHours: '24/7 Nurse & Ambulance · Physician 9:00 AM – 5:00 PM', facilities: ['First Aid', 'Consultation', 'Basic Pharmacy', '24/7 Ambulance'], description: 'Primary healthcare, injury care, and rapid hospital referral for campus residents.', latitude: 14.33551, longitude: 78.53891 },
];

export const demoDirectory = [
  // Administrative
  { id: 'dir-1', name: "Principal's Office", category: 'Administrative', building: 'Administration Building', floor: '1st Floor', roomNumber: 'ADM-101', latitude: 14.33571, longitude: 78.53841, phone: '+91-80-5550-1001', email: 'principal@campus360.demo', workingHours: 'Mon–Fri: 9:30 AM – 5:00 PM', inCharge: 'Dr. Harish Chandra', description: 'Chief academic and administrative head office.' },
  { id: 'dir-2', name: 'Administrative Office', category: 'Administrative', building: 'Administration Building', floor: 'Ground Floor', roomNumber: 'ADM-002', latitude: 14.33571, longitude: 78.53841, phone: '+91-80-5550-1002', email: 'adminoffice@campus360.demo', workingHours: 'Mon–Sat: 9:00 AM – 5:00 PM', inCharge: 'Dr. Suresh Bhatia', description: 'General campus operations, certificates, and official documentation.' },
  { id: 'dir-3', name: 'Examination Cell', category: 'Administrative', building: 'Administration Building', floor: '1st Floor', roomNumber: 'ADM-108', latitude: 14.33571, longitude: 78.53841, phone: '+91-80-5550-1003', email: 'exams@campus360.demo', workingHours: 'Mon–Fri: 9:30 AM – 4:30 PM', inCharge: 'Prof. Sanjay Tiwari', description: 'Exam timetables, hall tickets, grade cards, and revaluation queries.' },
  { id: 'dir-4', name: 'Accounts & Finance Office', category: 'Administrative', building: 'Administration Building', floor: 'Ground Floor', roomNumber: 'ADM-006', latitude: 14.33571, longitude: 78.53841, phone: '+91-80-5550-1004', email: 'accounts@campus360.demo', workingHours: 'Mon–Fri: 9:30 AM – 4:00 PM', inCharge: 'Ms. Neha Kapoor', description: 'Fee receipts, scholarships, and financial clearances.' },
  { id: 'dir-5', name: 'Admissions Office', category: 'Administrative', building: 'Administration Building', floor: 'Ground Floor', roomNumber: 'ADM-004', latitude: 14.33571, longitude: 78.53841, phone: '+91-80-5550-1005', email: 'admissions@campus360.demo', workingHours: 'Mon–Sat: 9:00 AM – 5:00 PM', inCharge: 'Mr. Vivek Joshi', description: 'New admissions, enrollment verification, and counseling desk.' },
  { id: 'dir-6', name: 'Training & Placement Cell', category: 'Administrative', building: 'Academic Block A', floor: '1st Floor', roomNumber: 'A-105', latitude: 14.33661, longitude: 78.53941, phone: '+91-80-5550-1006', email: 'placements@campus360.demo', workingHours: 'Mon–Fri: 9:00 AM – 5:30 PM', inCharge: 'Ms. Shalini Gupta', description: 'Campus recruitment drives, internships, and career workshops.' },
  { id: 'dir-7', name: 'Student Affairs Office', category: 'Administrative', building: 'Administration Building', floor: '1st Floor', roomNumber: 'ADM-112', latitude: 14.33571, longitude: 78.53841, phone: '+91-80-5550-1007', email: 'studentaffairs@campus360.demo', workingHours: 'Mon–Fri: 9:30 AM – 5:00 PM', inCharge: 'Dr. Rekha Sharma', description: 'Student clubs, grievance redressal, scholarships, and counseling.' },
  // Academic
  { id: 'dir-8', name: 'Computer Science & Engineering', category: 'Academic', building: 'Academic Block A', floor: '3rd Floor', roomNumber: 'A-310', latitude: 14.33661, longitude: 78.53941, phone: '+91-80-5550-1101', email: 'cse.hod@campus360.demo', workingHours: 'Mon–Fri: 9:00 AM – 5:00 PM', inCharge: 'Dr. Arvind Kulkarni', description: 'Department office for CSE programs, computing labs, and academic advising.' },
  { id: 'dir-9', name: 'Electronics & Communication', category: 'Academic', building: 'Academic Block B', floor: '3rd Floor', roomNumber: 'B-310', latitude: 14.33681, longitude: 78.53741, phone: '+91-80-5550-1102', email: 'ece.hod@campus360.demo', workingHours: 'Mon–Fri: 9:00 AM – 5:00 PM', inCharge: 'Dr. Meera Subramanian', description: 'Department office for ECE labs, project reviews, and student support.' },
  { id: 'dir-10', name: 'Electrical Engineering', category: 'Academic', building: 'Academic Block B', floor: '2nd Floor', roomNumber: 'B-210', latitude: 14.33681, longitude: 78.53741, phone: '+91-80-5550-1103', email: 'eee.hod@campus360.demo', workingHours: 'Mon–Fri: 9:00 AM – 5:00 PM', inCharge: 'Dr. Rajeshwar Rao', description: 'Power systems, control engineering, and machines labs.' },
  { id: 'dir-11', name: 'Mechanical Engineering', category: 'Academic', building: 'Academic Block C', floor: '2nd Floor', roomNumber: 'C-208', latitude: 14.33521, longitude: 78.53691, phone: '+91-80-5550-1104', email: 'me.hod@campus360.demo', workingHours: 'Mon–Fri: 9:00 AM – 5:00 PM', inCharge: 'Dr. Vikramaditya Sen', description: 'Mechanical department office, CAD lab, and manufacturing workshop.' },
  { id: 'dir-12', name: 'Civil Engineering', category: 'Academic', building: 'Academic Block C', floor: '1st Floor', roomNumber: 'C-104', latitude: 14.33521, longitude: 78.53691, phone: '+91-80-5550-1105', email: 'ce.hod@campus360.demo', workingHours: 'Mon–Fri: 9:00 AM – 5:00 PM', inCharge: 'Dr. Ananya Deshmukh', description: 'Structural, geotechnical, and surveying engineering department.' },
  // Facilities
  { id: 'dir-13', name: 'Central Library', category: 'Facility', building: 'Central Library', floor: 'Ground Floor', roomNumber: 'LIB-001', latitude: 14.33601, longitude: 78.53971, phone: '+91-80-5550-2101', email: 'library@campus360.demo', workingHours: 'Mon–Sat: 8:00 AM – 9:30 PM', inCharge: 'Ms. Sunita Rao', description: 'Book lending desk, digital access, and reading room reservations.' },
  { id: 'dir-14', name: 'Medical Room', category: 'Facility', building: 'Admin Annex', floor: 'Ground Floor', roomNumber: 'MED-001', latitude: 14.33551, longitude: 78.53891, phone: '+91-80-5550-2104', email: 'medical@campus360.demo', workingHours: '24/7 Emergency Support', inCharge: 'Dr. Rekha Menon', description: 'On-campus clinic, first aid, and emergency ambulance dispatch.' },
  { id: 'dir-15', name: 'Hostel Office', category: 'Facility', building: 'Hostel Block H-1', floor: 'Ground Floor', roomNumber: 'H1-002', latitude: 14.33431, longitude: 78.53991, phone: '+91-80-5550-2102', email: 'hostel@campus360.demo', workingHours: 'Mon–Sat: 9:00 AM – 6:00 PM', inCharge: 'Mr. Prakash Nair', description: 'Hostel room issues, outpass verification, and resident support.' },
  { id: 'dir-16', name: 'Transport Office', category: 'Facility', building: 'Main Gate West', floor: 'Ground Floor', roomNumber: 'TRN-001', latitude: 14.33581, longitude: 78.53721, phone: '+91-80-5550-2103', email: 'transport@campus360.demo', workingHours: 'Mon–Sat: 7:00 AM – 8:00 PM', inCharge: 'Mr. Deepak Shetty', description: 'Bus passes, routes, and campus shuttle schedule desk.' },
  { id: 'dir-17', name: 'Security Office', category: 'Facility', building: 'Main Gate', floor: 'Ground Floor', roomNumber: 'SEC-001', latitude: 14.33561, longitude: 78.53781, phone: '+91-80-5550-9111', email: 'security@campus360.demo', workingHours: '24/7 Operations', inCharge: 'Mr. Ramesh Gowda', description: 'Main gate control room, lost & found collection, and campus patrol.' },
  { id: 'dir-18', name: 'Sports Department', category: 'Facility', building: 'Sports Complex', floor: 'Ground Floor', roomNumber: 'SPT-001', latitude: 14.33461, longitude: 78.53621, phone: '+91-80-5550-2108', email: 'sports@campus360.demo', workingHours: 'Mon–Sat: 6:00 AM – 8:00 PM', inCharge: 'Coach Arun Kumar', description: 'Sports equipment issue, court bookings, and inter-college teams.' },
];

export const demoLostFound = [
  { id: 'lf-1', type: 'LOST' as const, title: 'Blue Matte Hydro Flask Water Bottle', description: 'Left near the 2nd row of A-301 after the DBMS lecture. Has a small coding sticker.', category: 'Personal Item', location: 'Academic Block A — Room 301', itemDate: daysFromNow(-1), imageUrl: null, contactName: 'Aarav Sharma', contactPhone: '+91-98000-10001', contactEmail: 'aarav.sharma@campus360.demo', reportedById: 'usr-stu-1', status: 'OPEN' as const },
  { id: 'lf-2', type: 'FOUND' as const, title: 'Casio fx-991EX Scientific Calculator', description: 'Found on the reading table near window section B. Deposited at the Library circulation desk.', category: 'Electronics', location: 'Central Library — 1st Floor', itemDate: daysFromNow(-2), imageUrl: null, contactName: 'Security / Library Desk', contactPhone: '+91-80-5550-2101', contactEmail: 'library@campus360.demo', reportedById: 'usr-adm-1', status: 'OPEN' as const },
  { id: 'lf-3', type: 'FOUND' as const, title: 'Black Leather Keychain with 3 Keys', description: 'Picked up outside Central Canteen entrance around 4:30 PM. Available at Main Gate Security Office.', category: 'Keys', location: 'Central Canteen', itemDate: daysFromNow(0), imageUrl: null, contactName: 'Security Office', contactPhone: '+91-80-5550-9111', contactEmail: 'security@campus360.demo', reportedById: 'usr-wrd-1', status: 'OPEN' as const },
];

export const demoEmergencyContacts = [
  { id: 'emg-1', title: 'Campus Emergency Control Room', category: 'Emergency', phone: '+91-80-5550-9110', altPhone: '112', location: 'Main Gate Security Hub', available: '24/7', priority: 1, description: 'Immediate response for any urgent campus safety or fire incident.' },
  { id: 'emg-2', title: 'Medical Room & Ambulance Dispatch', category: 'Medical', phone: '+91-80-5550-2104', altPhone: '108', location: 'Admin Annex, Ground Floor East', available: '24/7', priority: 1, description: 'Resident nurse, first aid, and emergency ambulance service.' },
  { id: 'emg-3', title: 'Campus Security Patrol Desk', category: 'Security', phone: '+91-80-5550-9111', altPhone: '+91-98000-00911', location: 'Main Gate, SEC-001', available: '24/7', priority: 2, description: 'Night patrol escort, gate access, and incident reporting.' },
  { id: 'emg-4', title: 'Administration & Chief Warden Helpline', category: 'Administration', phone: '+91-80-5550-1002', altPhone: '+91-80-5550-2102', location: 'Administration Building', available: '24/7 On-Call', priority: 3, description: 'Urgent administrative escalation and hostel emergencies.' },
];

export const demoDashboardContent = {
  id: 'dc-main',
  key: 'main',
  campusName: 'Campus360 Institute of Technology',
  tagline: 'Everything on Campus, Connected in One Place.',
  heroTitle: 'Welcome to Campus360',
  heroSubtitle: 'Your unified platform for QR attendance, digital outpasses, complaints, academics, events, and campus navigation.',
  heroImageUrl: '/images/campus-hero.jpg',
  primaryAccent: '#0f2557',
  tickerMessage: 'Spring 2027 End-Semester Exam Timetable is live · Innovate 2027 Tech Fest registrations close soon!',
};

export const demoBanners = [
  { id: 'bnr-1', title: 'Innovate 2027 Annual Tech Fest', subtitle: 'Register your team before the deadline to compete in coding sprints & robotics.', imageUrl: '/images/campus-hero.jpg', targetRole: 'STUDENT' as const, ctaLabel: 'Explore Events', ctaPath: '/student/events', isActive: true, sortOrder: 1 },
  { id: 'bnr-2', title: 'Smart QR Attendance Active', subtitle: 'Start classroom sessions with 60-second rotating tokens and live roster tracking.', imageUrl: '/images/campus-hero.jpg', targetRole: 'TEACHER' as const, ctaLabel: 'Open Attendance', ctaPath: '/teacher/attendance', isActive: true, sortOrder: 1 },
];
