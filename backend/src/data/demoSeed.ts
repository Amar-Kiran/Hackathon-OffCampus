// Fictional, clearly-labelled demo seed data shared by Prisma seed (backend/prisma/seed.ts)
// and the development demo-fallback store when DATABASE_URL is not configured.
// Do NOT place real personal information in this file.

export const demoDepartments = [
  {
    id: 'dept-cse',
    code: 'CSE',
    name: 'Computer Science & Engineering',
    description: 'Core computing, AI, systems, and software engineering programs.',
    building: 'Academic Block-1',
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
  { id: 'exam-mid1', name: 'Mid-Semester Exam 1', examType: 'INTERNAL', academicYear: '2026-27', maxMarks: 20 },
  { id: 'exam-mid2', name: 'Mid-Semester Exam 2', examType: 'INTERNAL', academicYear: '2026-27', maxMarks: 20 },
  { id: 'exam-mid3', name: 'Mid-Semester Exam 3', examType: 'INTERNAL', academicYear: '2026-27', maxMarks: 20 },
  { id: 'exam-end', name: 'End-Semester Examination', examType: 'SEMESTER', academicYear: '2026-27', maxMarks: 60 },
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
  { id: 'mrk-1', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-1', updatedById: 'tch-1', marksObtained: 18, maxMarks: 20, grade: null, remarks: 'Strong SQL normalization & indexing work' },
  { id: 'mrk-2', examinationId: 'exam-mid1', subjectId: 'sub-cs602', studentProfileId: 'stu-1', updatedById: 'tch-2', marksObtained: 16, maxMarks: 20, grade: null, remarks: 'Good grasp of scheduling algorithms' },
  { id: 'mrk-3', examinationId: 'exam-mid1', subjectId: 'sub-cs603', studentProfileId: 'stu-1', updatedById: 'tch-2', marksObtained: 14, maxMarks: 20, grade: null, remarks: 'Review subnetting problems' },
  { id: 'mrk-4', examinationId: 'exam-mid1', subjectId: 'sub-cs604', studentProfileId: 'stu-1', updatedById: 'tch-1', marksObtained: 17, maxMarks: 20, grade: null, remarks: 'Clear architecture diagramming' },
  { id: 'mrk-5', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-2', updatedById: 'tch-1', marksObtained: 19, maxMarks: 20, grade: null, remarks: 'Top scorer in section' },
  { id: 'mrk-6', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-3', updatedById: 'tch-1', marksObtained: 11, maxMarks: 20, grade: null, remarks: 'Needs extra practice on transactions' },
  { id: 'mrk-7', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-4', updatedById: 'tch-1', marksObtained: 16, maxMarks: 20, grade: null, remarks: 'Consistent performance' },
  { id: 'mrk-8', examinationId: 'exam-mid1', subjectId: 'sub-cs601', studentProfileId: 'stu-5', updatedById: 'tch-1', marksObtained: 13, maxMarks: 20, grade: null, remarks: 'Satisfactory' },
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

// Verified internal IIIT RGUKT RK Valley campus buildings & facilities (OpenStreetMap way/829050695)
export const demoCampusBuildings = [
  { id: 'bld-ab1', name: 'Academic Block 1', code: 'AB-1', description: 'Primary academic block with lecture halls and department offices.', latitude: 14.335162, longitude: 78.537117, category: 'Academic', floors: 3 },
  { id: 'bld-ab2', name: 'Academic Block 2', code: 'AB-2', description: 'Multi-story academic block with classrooms and faculty cabins.', latitude: 14.335241, longitude: 78.539689, category: 'Academic', floors: 3 },
  { id: 'bld-cse', name: 'CSE Block', code: 'CSE', description: 'Computer Science & Engineering classrooms and computing labs.', latitude: 14.335895, longitude: 78.541528, category: 'Academic', floors: 3 },
  { id: 'bld-ece', name: 'ECE Block', code: 'ECE', description: 'Electronics & Communication Engineering wing and labs.', latitude: 14.334397, longitude: 78.541620, category: 'Academic', floors: 3 },
  { id: 'bld-eee', name: 'EEE Block', code: 'EEE', description: 'Electrical & Electronics Engineering classrooms and machines labs.', latitude: 14.336944, longitude: 78.542585, category: 'Academic', floors: 3 },
  { id: 'bld-mech', name: 'Mechanical Block', code: 'MECH', description: 'Mechanical Engineering classrooms and design studios.', latitude: 14.336400, longitude: 78.543569, category: 'Academic', floors: 3 },
  { id: 'bld-civil', name: 'Civil Block', code: 'CIVIL', description: 'Civil Engineering classrooms, surveying, and structural labs.', latitude: 14.334872, longitude: 78.543651, category: 'Academic', floors: 3 },
  { id: 'bld-chem', name: 'Chemical Block', code: 'CHEM', description: 'Chemical Engineering classrooms and process laboratories.', latitude: 14.335359, longitude: 78.542677, category: 'Academic', floors: 3 },
  { id: 'bld-mme', name: 'MME Block', code: 'MME', description: 'Metallurgical & Materials Engineering classrooms and labs.', latitude: 14.337387, longitude: 78.541446, category: 'Academic', floors: 3 },
  { id: 'bld-lab', name: 'Lab Complex', code: 'LAB', description: 'Central engineering and science laboratory complex.', latitude: 14.336150, longitude: 78.538128, category: 'Academic', floors: 2 },
  { id: 'bld-wksp', name: 'Mechanical Workshop', code: 'WKSP', description: 'Central fabrication, machining, and engineering workshop.', latitude: 14.336172, longitude: 78.538640, category: 'Academic', floors: 1 },
  { id: 'bld-lib', name: 'Central Library', code: 'LIB', description: 'Central campus library, reading rooms, and digital journals.', latitude: 14.335594, longitude: 78.538407, category: 'Library', floors: 3 },
  { id: 'bld-mgmt', name: 'Management & Administrative Block', code: 'ADMIN', description: 'University administration, management offices, and examination wing.', latitude: 14.338985, longitude: 78.536845, category: 'Administration', floors: 2 },
  { id: 'bld-bh1', name: 'Boys Hostel 1 (BH-1)', code: 'BH-1', description: 'Boys residential hostel block 1.', latitude: 14.333902, longitude: 78.536685, category: 'Hostel', floors: 4 },
  { id: 'bld-bh2', name: 'Boys Hostel 2 (BH-2)', code: 'BH-2', description: 'Boys residential hostel block 2.', latitude: 14.334319, longitude: 78.540243, category: 'Hostel', floors: 4 },
  { id: 'bld-gh1', name: 'Girls Hostel 1 (GH-1)', code: 'GH-1', description: 'Girls residential hostel block 1.', latitude: 14.334385, longitude: 78.537779, category: 'Hostel', floors: 4 },
  { id: 'bld-gh2', name: 'Girls Hostel 2 (GH-2)', code: 'GH-2', description: 'Girls residential hostel block 2.', latitude: 14.334329, longitude: 78.539040, category: 'Hostel', floors: 4 },
  { id: 'bld-hosp', name: 'RKV Hospital', code: 'HOSP', description: 'Campus medical center and 24/7 health clinic.', latitude: 14.337060, longitude: 78.532596, category: 'Medical', floors: 1 },
  { id: 'bld-sports', name: 'Sports Complex & Post Office', code: 'SPT', description: 'Campus sports complex, indoor courts, and post office.', latitude: 14.337239, longitude: 78.533597, category: 'Sports', floors: 1 },
];

export const demoCampusLocations = [
  // Academic Buildings
  { id: 'loc-ab1', name: 'Academic Block 1', category: 'Academic', buildingId: 'bld-ab1', building: 'Academic Block 1', floor: 'Ground – 2nd Floor', description: 'Primary academic classrooms, lecture halls, and department offices.', landmarks: 'North-west of BH-1, south of Main Entrance road', facilities: ['Smart Classrooms', 'Faculty Cabins', 'Wi-Fi'], latitude: 14.335162, longitude: 78.537117, isVerified: true },
  { id: 'loc-ab2', name: 'Academic Block 2', category: 'Academic', buildingId: 'bld-ab2', building: 'Academic Block 2', floor: 'Ground – 2nd Floor', description: 'Multi-story academic block with lecture halls and department wings.', landmarks: 'East of Central Library, north of GH-2', facilities: ['Lecture Halls', 'Seminar Rooms', 'Wi-Fi'], latitude: 14.335241, longitude: 78.539689, isVerified: true },
  { id: 'loc-cse', name: 'CSE Block', category: 'Academic', buildingId: 'bld-cse', building: 'CSE Block', floor: 'Ground – 2nd Floor', description: 'Computer Science & Engineering classrooms, computing labs, and faculty offices.', landmarks: 'North of ECE Block in the engineering cluster', facilities: ['Computing Labs', 'Wi-Fi', 'Smart Boards'], latitude: 14.335895, longitude: 78.541528, isVerified: true },
  { id: 'loc-ece', name: 'ECE Block', category: 'Academic', buildingId: 'bld-ece', building: 'ECE Block', floor: 'Ground – 2nd Floor', description: 'Electronics & Communication Engineering wing and electronics laboratories.', landmarks: 'South of CSE Block, east of BH-2', facilities: ['VLSI Lab', 'Communication Lab', 'Wi-Fi'], latitude: 14.334397, longitude: 78.541620, isVerified: true },
  { id: 'loc-eee', name: 'EEE Block', category: 'Academic', buildingId: 'bld-eee', building: 'EEE Block', floor: 'Ground – 2nd Floor', description: 'Electrical & Electronics Engineering classrooms and power systems labs.', landmarks: 'East of MME Block, north of Chemical Block', facilities: ['Machines Lab', 'Power Systems Lab', 'Wi-Fi'], latitude: 14.336944, longitude: 78.542585, isVerified: true },
  { id: 'loc-mech', name: 'Mechanical Block', category: 'Academic', buildingId: 'bld-mech', building: 'Mechanical Block', floor: 'Ground – 2nd Floor', description: 'Mechanical Engineering classrooms, CAD/CAM labs, and design studios.', landmarks: 'East of EEE Block, north of Civil Block', facilities: ['CAD Studio', 'Thermal Lab', 'Wi-Fi'], latitude: 14.336400, longitude: 78.543569, isVerified: true },
  { id: 'loc-civil', name: 'Civil Block', category: 'Academic', buildingId: 'bld-civil', building: 'Civil Block', floor: 'Ground – 2nd Floor', description: 'Civil Engineering classrooms, surveying, and structural testing labs.', landmarks: 'South of Mechanical Block, east of Chemical Block', facilities: ['Surveying Lab', 'Materials Lab', 'Wi-Fi'], latitude: 14.334872, longitude: 78.543651, isVerified: true },
  { id: 'loc-chem', name: 'Chemical Block', category: 'Academic', buildingId: 'bld-chem', building: 'Chemical Block', floor: 'Ground – 2nd Floor', description: 'Chemical Engineering classrooms, reaction engineering, and process labs.', landmarks: 'South of EEE Block, west of Civil Block', facilities: ['Process Lab', 'Analytical Lab', 'Wi-Fi'], latitude: 14.335359, longitude: 78.542677, isVerified: true },
  { id: 'loc-mme', name: 'MME Block', category: 'Academic', buildingId: 'bld-mme', building: 'MME Block', floor: 'Ground – 2nd Floor', description: 'Metallurgical & Materials Engineering classrooms and material testing labs.', landmarks: 'North-west of EEE Block, east of IQAC', facilities: ['Metallography Lab', 'Material Testing', 'Wi-Fi'], latitude: 14.337387, longitude: 78.541446, isVerified: true },
  { id: 'loc-lab', name: 'Lab Complex', category: 'Academic', buildingId: 'bld-lab', building: 'Lab Complex', floor: 'Ground & 1st Floor', description: 'Central science and engineering laboratory complex.', landmarks: 'North of Central Library, west of Mechanical Workshop', facilities: ['Physics Lab', 'Chemistry Lab', 'Computing'], latitude: 14.336150, longitude: 78.538128, isVerified: true },
  { id: 'loc-wksp', name: 'Mechanical Workshop', category: 'Academic', buildingId: 'bld-wksp', building: 'Mechanical Workshop', floor: 'Ground Floor', description: 'Central machining, carpentry, welding, and fabrication workshop.', landmarks: 'East of Lab Complex, north of Central Library', facilities: ['CNC Bay', 'Lathe Machines', 'Safety Gear'], latitude: 14.336172, longitude: 78.538640, isVerified: true },
  { id: 'loc-oldacad', name: 'Old Campus Academic Blocks', category: 'Academic', buildingId: 'bld-ab1', building: 'Old Campus Academic Blocks', floor: 'Ground & 1st Floor', description: 'Phase-1 academic classrooms and PUC lecture halls.', landmarks: 'North of Old Campus Girls Hostels', facilities: ['Classrooms', 'Lecture Halls'], latitude: 14.339173, longitude: 78.537580, isVerified: true },

  // Library
  { id: 'loc-lib', name: 'Central Library', category: 'Library', buildingId: 'bld-lib', building: 'Central Library', floor: 'Ground – 2nd Floor', description: 'Central campus library with textbooks, reference sections, digital journals, and reading halls.', landmarks: 'Center of academic zone, south of Lab Complex', facilities: ['Reading Hall', 'E-Resources', 'Wi-Fi', 'Quiet Zone'], latitude: 14.335594, longitude: 78.538407, isVerified: true },

  // Administrative Buildings
  { id: 'loc-mgmt', name: 'Management & Administrative Block', category: 'Administration', buildingId: 'bld-mgmt', building: 'Management Block', floor: 'Ground & 1st Floor', description: 'Administrative offices, Director office, Examination cell, and university management.', landmarks: 'West of Old Campus Academic Blocks', facilities: ['Admin Desk', 'Exam Cell', 'Accounts'], latitude: 14.338985, longitude: 78.536845, isVerified: true },
  { id: 'loc-iqac', name: 'IQAC Building', category: 'Administration', buildingId: 'bld-mgmt', building: 'IQAC', floor: 'Ground & 1st Floor', description: 'Internal Quality Assurance Cell and academic coordination office.', landmarks: 'South-west of MME Block, north-west of CSE Block', facilities: ['Conference Room', 'Quality Cell'], latitude: 14.336814, longitude: 78.540676, isVerified: true },

  // Hostels & Residential
  { id: 'loc-bh1', name: 'Boys Hostel 1 (BH-1)', category: 'Hostel', buildingId: 'bld-bh1', building: 'BH-1', floor: 'Ground – 3rd Floor', description: 'Boys residential hostel block 1.', landmarks: 'South of Academic Block 1, west of GH-1', facilities: ['Wi-Fi', 'Water Cooler', 'Common Room'], latitude: 14.333902, longitude: 78.536685, isVerified: true },
  { id: 'loc-bh2', name: 'Boys Hostel 2 (BH-2)', category: 'Hostel', buildingId: 'bld-bh2', building: 'BH-2', floor: 'Ground – 3rd Floor', description: 'Boys residential hostel block 2.', landmarks: 'East of GH-2, west of ECE Block', facilities: ['Wi-Fi', 'Study Lounge', 'Security Desk'], latitude: 14.334319, longitude: 78.540243, isVerified: true },
  { id: 'loc-gh1', name: 'Girls Hostel 1 (GH-1)', category: 'Hostel', buildingId: 'bld-gh1', building: 'GH-1', floor: 'Ground – 3rd Floor', description: 'Girls residential hostel block 1.', landmarks: 'East of BH-1, north of Mess 1,2,3,4', facilities: ['Wi-Fi', 'Common Room', 'Security Desk'], latitude: 14.334385, longitude: 78.537779, isVerified: true },
  { id: 'loc-gh2', name: 'Girls Hostel 2 (GH-2)', category: 'Hostel', buildingId: 'bld-gh2', building: 'GH-2', floor: 'Ground – 3rd Floor', description: 'Girls residential hostel block 2.', landmarks: 'East of GH-1, north of Mess 5,6,7,8', facilities: ['Wi-Fi', 'Reading Hall', 'Security Desk'], latitude: 14.334329, longitude: 78.539040, isVerified: true },
  { id: 'loc-ogh1', name: 'Old Campus Girls Hostel 1', category: 'Hostel', buildingId: 'bld-gh1', building: 'Old Campus GH-1', floor: 'Ground – 2nd Floor', description: 'Old campus girls residential hostel block 1.', landmarks: 'South of Old Campus Academic Blocks', facilities: ['Wi-Fi', 'Security Desk'], latitude: 14.338360, longitude: 78.538290, isVerified: true },
  { id: 'loc-ogh2', name: 'Old Campus Girls Hostel 2', category: 'Hostel', buildingId: 'bld-gh2', building: 'Old Campus GH-2', floor: 'Ground – 2nd Floor', description: 'Old campus girls residential hostel block 2.', landmarks: 'West of Old Campus Girls Hostel 1', facilities: ['Wi-Fi', 'Security Desk'], latitude: 14.338299, longitude: 78.537018, isVerified: true },
  { id: 'loc-fq', name: 'Faculty Quarters', category: 'Hostel', buildingId: 'bld-bh1', building: 'Faculty Quarters (FQ)', floor: 'Ground & 1st Floor', description: 'Residential quarters for campus faculty and staff.', landmarks: 'Western residential sector of campus', facilities: ['Residential', 'Parking'], latitude: 14.337675, longitude: 78.527977, isVerified: true },
  { id: 'loc-guest', name: 'Guest House RKV', category: 'Hostel', buildingId: 'bld-bh1', building: 'Guest House RKV', floor: 'Ground & 1st Floor', description: 'University guest house for visiting faculty, officials, and guests.', landmarks: 'South campus on Guest House Road', facilities: ['Guest Rooms', 'Dining', 'Parking'], latitude: 14.331905, longitude: 78.536511, isVerified: true },

  // Food Facilities
  { id: 'loc-mess1', name: 'Mess 1, 2, 3, 4', category: 'Food', buildingId: 'bld-bh1', building: 'Mess Block 1-4', floor: 'Ground Floor', description: 'Student dining hall serving Mess 1, 2, 3, and 4.', landmarks: 'South of GH-1', facilities: ['Dining Hall', 'RO Water'], latitude: 14.333726, longitude: 78.537823, isVerified: true },
  { id: 'loc-mess5', name: 'Mess 5, 6, 7, 8', category: 'Food', buildingId: 'bld-bh2', building: 'Mess Block 5-8', floor: 'Ground Floor', description: 'Student dining hall serving Mess 5, 6, 7, and 8.', landmarks: 'South of GH-2', facilities: ['Dining Hall', 'RO Water'], latitude: 14.333710, longitude: 78.538946, isVerified: true },
  { id: 'loc-oldmess', name: 'Old Campus Mess Block', category: 'Food', buildingId: 'bld-gh1', building: 'Old Campus Mess', floor: 'Ground Floor', description: 'Dining hall in the Old Campus sector.', landmarks: 'East of Old Campus Academic Blocks', facilities: ['Dining Hall', 'RO Water'], latitude: 14.339196, longitude: 78.538819, isVerified: true },
  { id: 'loc-shop', name: 'Shopping Complex & Canteen', category: 'Food', buildingId: 'bld-sports', building: 'Shopping Complex', floor: 'Ground Floor', description: 'Campus shopping complex, snacks, stationery, and student utilities.', landmarks: 'East of Sports Complex & Post Office', facilities: ['Snacks & Tea', 'Stationery', 'General Store'], latitude: 14.337214, longitude: 78.534053, isVerified: true },

  // Medical Facilities
  { id: 'loc-hosp', name: 'RKV Hospital (Medical Centre)', category: 'Medical', buildingId: 'bld-hosp', building: 'RKV Hospital', floor: 'Ground Floor', description: '24/7 campus hospital with resident doctors, nurses, and ambulance service.', landmarks: 'West of Mallelamma Temple and Sports Complex', facilities: ['24/7 Emergency', 'Consultation', 'Pharmacy', 'Ambulance'], latitude: 14.337060, longitude: 78.532596, isVerified: true },

  // Sports Facilities
  { id: 'loc-sports', name: 'Sports Complex & Post Office', category: 'Sports', buildingId: 'bld-sports', building: 'Sports Complex', floor: 'Ground Floor', description: 'Campus sports complex, indoor courts, grounds, and campus post office.', landmarks: 'Between Mallelamma Temple and Shopping Complex', facilities: ['Indoor Games', 'Sports Ground', 'Post Office'], latitude: 14.337239, longitude: 78.533597, isVerified: true },

  // Other Facilities
  { id: 'loc-gate1', name: 'Main Gate 1', category: 'Other', buildingId: 'bld-ab1', building: 'Main Gate 1', floor: 'Ground Floor', description: 'Primary campus entry gate at the junction of IIIT RK Valley Road and the Main Campus Avenue.', landmarks: 'Main campus entrance near Rajiv Gandhi Statue (OSM node 3147402900)', facilities: ['Security Gate', 'Visitor Check'], latitude: 14.330016, longitude: 78.536310, isVerified: true },
  { id: 'loc-gate2', name: 'Second Gate', category: 'Other', buildingId: 'bld-bh2', building: 'Second Gate', floor: 'Ground Floor', description: 'South-east campus gate near ECE Block and Boys Hostel 2.', landmarks: 'South-east campus perimeter', facilities: ['Security Gate'], latitude: 14.333086, longitude: 78.541381, isVerified: true },
  { id: 'loc-sac', name: 'Student Activity Center (SAC)', category: 'Other', buildingId: 'bld-cse', building: 'SAC', floor: 'Ground & 1st Floor', description: 'Student clubs, cultural events, auditorium gatherings, and extracurricular activities.', landmarks: 'North-west of MME Block', facilities: ['Event Hall', 'Club Rooms'], latitude: 14.338665, longitude: 78.540397, isVerified: true },
  { id: 'loc-bank', name: 'SBH Bank', category: 'Other', buildingId: 'bld-sports', building: 'SBH Bank', floor: 'Ground Floor', description: 'On-campus bank branch and ATM services.', landmarks: 'East of Shopping Complex', facilities: ['Banking', 'ATM'], latitude: 14.337293, longitude: 78.534577, isVerified: true },
  { id: 'loc-police', name: 'RKV Police Station', category: 'Other', buildingId: 'bld-mgmt', building: 'RKV Police Station', floor: 'Ground Floor', description: 'On-campus police outpost and campus safety desk.', landmarks: 'North-west of Old Campus Girls Hostel 2', facilities: ['24/7 Security'], latitude: 14.337915, longitude: 78.536260, isVerified: true },
  { id: 'loc-power', name: 'Power House', category: 'Other', buildingId: 'bld-ab1', building: 'Power House', floor: 'Ground Floor', description: 'Campus electrical substation and backup power utility.', landmarks: 'West of Academic Block 1', facilities: ['Power Substation'], latitude: 14.335084, longitude: 78.536433, isVerified: true },
  { id: 'loc-temple', name: 'Mallelamma Temple', category: 'Other', buildingId: 'bld-hosp', building: 'Mallelamma Temple', floor: 'Ground Floor', description: 'Campus temple located between RKV Hospital and Sports Complex.', landmarks: 'Between RKV Hospital and Sports Complex', facilities: ['Place of Worship'], latitude: 14.337080, longitude: 78.533120, isVerified: true },
  { id: 'loc-statue', name: 'Rajiv Gandhi Statue', category: 'Other', buildingId: 'bld-ab1', building: 'Rajiv Gandhi Statue', floor: 'Open Plaza', description: 'Campus landmark statue on the southern entry avenue.', landmarks: 'South campus entry road', facilities: ['Landmark'], latitude: 14.330403, longitude: 78.536434, isVerified: true },
  { id: 'loc-ecopark', name: 'Rajiv Eco Park', category: 'Other', buildingId: 'bld-ab1', building: 'Rajiv Eco Park', floor: 'Open Park', description: 'Green eco-park inside the south-west campus boundary.', landmarks: 'South-west campus boundary', facilities: ['Walking Trails', 'Green Zone'], latitude: 14.331418, longitude: 78.528426, isVerified: true },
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
