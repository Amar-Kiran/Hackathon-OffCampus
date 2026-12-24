# Campus360 — Database Design (PostgreSQL + Prisma)

Schema location: `backend/prisma/schema.prisma`

## Entity Groups

1. **Users & Academic Structure**
   - `Department`, `User`, `StudentProfile`, `TeacherProfile`, `Class`, `Section`, `Subject`, `StudentEnrollment`, `TeacherAssignment`.
   - `User.passwordHash` is nullable during the Core MVP so the schema requires no breaking migration when authentication is added later.

2. **Smart Attendance Management**
   - `AttendanceSession` — uniquely identified by `sessionCode`, linked to `TeacherProfile`, `Subject`, `Section`.
   - `AttendanceQRToken` — stores SHA-256 `tokenHash` (unique), `type` (`CLASSROOM` | `INDIVIDUAL`), `expiresAt` (exactly 60s from creation), `isUsed`, and optional `targetStudentId` for individual faculty-assisted tokens.
   - `AttendanceRecord` — enforces `@@unique([sessionId, studentProfileId])` at the database level so duplicate submissions are impossible even under concurrent scans. Tracks `source` (`REGULAR_QR`, `INDIVIDUAL_QR`, `FACULTY_CORRECTED`).
   - `AttendanceCorrectionAudit` — append-only history storing `actorUserId`, `previousStatus`, `newStatus`, and mandatory `reason`.

3. **Digital Outpass Management**
   - `OutpassRequest` (`outpassCode` unique, `verificationToken` unique once approved).
   - `OutpassApproval` (stores approver decision and mandatory rejection remarks).
   - `OutpassVerification` (audit log of gate/warden QR verifications).

4. **Complaint Management**
   - `Complaint` (`complaintCode` unique, category, status workflow).
   - `ComplaintAssignment` (department assignment).
   - `ComplaintUpdate` (timeline messages visible to student, admin, warden).
   - `ComplaintAttachment` (file metadata + Storage URL).

5. **Events & Announcements**
   - `Event` & `EventRegistration` (`@@unique([eventId, userId])` prevents duplicate registrations).
   - `Announcement` (priority `NORMAL` / `IMPORTANT` / `URGENT`, `targetRoles[]`) & `AnnouncementAttachment`.

6. **Marks & Exam Schedules**
   - `Examination`, `MarksRecord` (`@@unique([examinationId, subjectId, studentProfileId])`), `ExamSchedule`.

7. **Campus Guide, Services & Directory**
   - `CampusBuilding`, `CampusLocation`, `CampusService`, `DepartmentDirectory`, `LostFoundItem`, `EmergencyContact`.

8. **Dashboard Content Management**
   - `DashboardContent` (singleton key `main` holding hero image, title, tagline, ticker).
   - `CampusBanner` (role-targeted promotional/info banners).

## Key Integrity Decisions
- **Hashing QR Tokens:** Only SHA-256 hashes of QR tokens are stored in `AttendanceQRToken`, so even direct read access to the database cannot forge active classroom tokens.
- **Transactional Verification:** Attendance verification marks individual tokens used and creates the attendance record inside a Prisma transaction (`$transaction`) so race conditions cannot double-spend a token or create duplicate rows.
- **Cascade & Restrict Rules:** Core academic references (`Department`, `Class`, `Subject`) use `onDelete: Restrict` to prevent accidental orphaned records, while dependent logs/tokens cascade cleanly.
