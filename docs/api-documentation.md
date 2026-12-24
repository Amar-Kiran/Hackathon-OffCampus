# Campus360 — REST API Documentation

Base URL (local): `http://localhost:5000/api`

All responses use a consistent JSON envelope:
```json
{
  "success": true,
  "message": "Optional message",
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 42 }
}
```

Errors return appropriate HTTP status codes (`400`, `403`, `404`, `409`, `422`, `500`):
```json
{
  "success": false,
  "error": "Descriptive error message",
  "details": []
}
```

---

## Health & System
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Returns server status, `dataMode` (`postgresql` or `demo-fallback`), `database`, `storage`, and `serverTime`. |
| `POST` | `/upload` | Multipart file upload (validated image/PDF, max 5 MB). Uses Supabase Storage if configured or local disk fallback. |

## Students (`/api/students`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/students` | List students (filter by `departmentId`, `search`). |
| `GET` | `/students/:id` | Get single student profile with enrollment details. |
| `GET` | `/students/:id/dashboard` | Aggregated student dashboard metrics, attendance %, upcoming exams, events, announcements, pending outpasses & complaints. |
| `PUT` | `/students/:id` | Update editable student profile fields. |

## Teachers (`/api/teachers`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/teachers` | List teachers with assigned subjects & sections. |
| `GET` | `/teachers/:id/dashboard` | Teacher dashboard summary, today's sessions, announcements, and assigned subjects. |
| `PUT` | `/teachers/:id` | Update editable teacher profile fields. |

## Admin (`/api/admin`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/admin/overview` | Platform KPIs, attendance overview charts, low-attendance students, recent activity. |
| `GET` / `PUT` | `/admin/dashboard-content` | Read/update hero photograph, title, tagline, ticker message. |
| `GET` / `POST` / `PUT` / `DELETE` | `/admin/banners` | Manage campus banners. |
| `POST` / `PUT` / `DELETE` | `/admin/students` | Manage student records. |
| `POST` / `PUT` / `DELETE` | `/admin/teachers` | Manage teacher records. |
| `GET` / `POST` / `DELETE` | `/admin/departments` | Manage departments. |
| `GET` / `POST` | `/admin/classes` | Manage classes and sections. |
| `GET` / `POST` | `/admin/subjects` | Manage subjects and teacher assignments. |

## Warden (`/api/warden`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/warden/dashboard` | Pending/approved/rejected outpasses, hostel complaints, recent activity. |

## Smart Attendance (`/api/attendance`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/attendance/sessions` | List attendance sessions (filter by `teacherProfileId`, `sectionId`, `subjectId`, `status`). |
| `POST` | `/attendance/sessions` | Start a new attendance session. |
| `GET` | `/attendance/sessions/:id` | Live session view: roster, present list, not-yet-marked list, correction audits. |
| `POST` | `/attendance/sessions/:id/close` | Close an active session. |
| `POST` | `/attendance/qr/generate` | Generate a 60-second classroom QR token for an active session. |
| `POST` | `/attendance/qr/verify` | Verify classroom QR token (`token`, `studentProfileId`) using server time and save `REGULAR_QR` record. |
| `POST` | `/attendance/individual-qr/generate` | Generate a single-use, 60-second, student-bound QR token (`sessionId`, `studentProfileId`, `teacherProfileId`). |
| `POST` | `/attendance/individual-qr/verify` | Verify individual QR token and save `INDIVIDUAL_QR` record atomically. |
| `POST` | `/attendance/records/correct` | Faculty correction with mandatory `reason`; appends `AttendanceCorrectionAudit`. |
| `GET` | `/attendance/records` | Filterable attendance history (admin & faculty). |
| `GET` | `/attendance/student/:studentProfileId` | Overall %, subject-wise %, shortage warnings (< 75%), and date-wise history. |
| `GET` | `/attendance/audits` | Audit trail of all faculty attendance corrections. |
| `GET` | `/attendance/reports/low-attendance` | Students below threshold (`?threshold=75`). |

## Digital Outpass (`/api/outpasses`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/outpasses` | List outpass requests (filter by `studentProfileId`, `status`, `search`). |
| `GET` | `/outpasses/:id` | Single outpass with approval & verification history. |
| `POST` | `/outpasses` | Submit a new outpass request (validates return > departure). |
| `POST` | `/outpasses/:id/approve` | Warden/Admin approves and generates unique verification QR token. |
| `POST` | `/outpasses/:id/reject` | Warden/Admin rejects with mandatory `reason`. |
| `POST` | `/outpasses/:id/cancel` | Student cancels pending request. |
| `POST` | `/outpasses/verify` | Verify approved digital outpass by `verificationToken` or `outpassCode`. |

## Complaints (`/api/complaints`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/complaints` | List complaints (filter by `studentProfileId`, `category`, `status`, `departmentId`, `search`). |
| `GET` | `/complaints/:id` | Single complaint with full timeline updates. |
| `POST` | `/complaints` | Submit a complaint (generates unique `CMP-YYYY-XXXX` ID). |
| `POST` | `/complaints/:id/assign` | Admin assigns complaint to a department. |
| `PATCH` | `/complaints/:id/status` | Update status (`ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED` with mandatory reason). |
| `POST` | `/complaints/:id/updates` | Append a progress remark. |

## Events (`/api/events`) & Announcements (`/api/announcements`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` / `POST` / `PUT` / `DELETE` | `/events` | List/create/edit/delete events (with registration counts). |
| `POST` | `/events/:id/register` | Register a user for an event (prevents duplicates & checks deadline/capacity). |
| `DELETE` | `/events/:id/register` | Cancel registration. |
| `GET` / `POST` / `PUT` / `DELETE` | `/announcements` | Manage announcements with category, priority, and target roles. |

## Marks (`/api/marks`) & Exam Schedules (`/api/exams`, `/api/exam-schedules`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/marks` | View marks (filter by `studentProfileId`, `subjectId`, `examinationId`). |
| `POST` | `/marks/bulk` | Teacher creates/updates marks (enforces teacher-to-subject assignment check!). |
| `GET` | `/exams` | List examination terms (`Mid-Sem 1`, `Mid-Sem 2`, `End-Sem`). |
| `GET` / `POST` / `PUT` / `DELETE` | `/exam-schedules` | Manage and view published exam timetables. |

## Campus Guide, Services, Directory, Lost & Found, Emergency (`/api/campus`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` / `POST` / `PUT` / `DELETE` | `/campus/locations` | Searchable map locations & building coordinates. |
| `GET` | `/campus/buildings` | Building list for map markers. |
| `GET` / `POST` / `PUT` / `DELETE` | `/campus/services` | Library, Hostel, Transport, Medical services. |
| `GET` / `POST` / `PUT` / `DELETE` | `/campus/directory` | Searchable Academic, Administrative & Facility directory. |
| `GET` / `POST` / `PATCH` / `DELETE` | `/campus/lost-found` | Lost & Found item listings and status updates. |
| `GET` / `POST` / `PUT` / `DELETE` | `/campus/emergency-contacts` | Emergency contacts (medical, security, admin). |
