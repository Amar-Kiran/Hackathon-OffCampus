# Campus360 — Smart Campus Platform (Core MVP)

**Tagline:** *Everything on Campus, Connected in One Place.*

Campus360 is a unified smart-campus platform connecting **Students**, **Teachers**, **Admins**, and **Wardens** through a modular monolithic architecture powered by React, TypeScript, Express.js, Prisma ORM, and PostgreSQL.

> **Important MVP Demo Navigation Note:**  
> This initial Core MVP intentionally omits login, signup, and registration pages. Opening the app lands directly on a **Role Selection Page** where reviewers choose `Student`, `Teacher`, `Admin`, or `Warden` to open that role's dashboard and navigation menu. This is a **temporary demonstration mechanism only**—it does *not* provide authentication or security. The codebase is structured (`backend/src/middleware/roleContext.ts`, nullable `User.passwordHash`, `JWT_SECRET` env slot) for real JWT authentication and server-enforced RBAC in a future phase.

---

## Technology Stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide React, React Router DOM, TanStack Query, Axios, Zod, Recharts, Leaflet + React Leaflet (OpenStreetMap), `html5-qrcode` (camera-only live scanning).
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, Zod, Multer, `qrcode`, Node `crypto`, `@supabase/supabase-js` (optional cloud storage).
- **Database:** PostgreSQL (Supabase / Render / Local PostgreSQL).

---

## Implemented Modules (Complete Core MVP)

1. **Smart Attendance Management** — Faculty session creation, 60-second classroom QR generation (SHA-256 hashed tokens, server-time expiry), camera-only student QR scanning (no gallery upload), faculty-assisted student-bound single-use individual QR workflow, duplicate prevention (`@@unique([sessionId, studentProfileId])`), mandatory-reason corrections with audit trail, student shortage warnings (< 75%), and admin CSV export.
2. **Digital Outpass Management** — Student submission with return > departure validation, warden approval/rejection (mandatory rejection reason), digital outpass QR generation, and warden/gate verification endpoint.
3. **Complaint Management System** — 9 categories, unique tracking IDs (`CMP-YYYY-XXXX`), optional attachment upload, admin department assignment, status timeline, mandatory rejection reason, and warden hostel complaints view.
4. **Events & Announcements** — Event publishing, registration with duplicate/capacity/deadline checks, role-targeted announcements with Normal / Important / Urgent highlighting.
5. **Marks Management** — Teacher marks entry enforced against assigned subjects, automatic backend grade computation, student marks viewer.
6. **Exam Schedules** — Admin timetable publishing and student published-schedule viewer.
7. **Smart Campus Guide** — Interactive Leaflet + OpenStreetMap campus map with demo building markers, search, location details, and basic suggested routes from Main Gate.
8. **Campus Services & Directory** — Library, Hostel, Transport, Medical services; searchable Administrative/Academic/Facility directory with Call/Email/Locate links; Lost & Found reporting & listings; 24/7 Emergency Contacts.
9. **Admin Dashboard Content Management** — Live-preview CMS for the campus hero photograph, institution name, tagline, welcome copy, and dashboard ticker message reflected across all portals.

---

## Folder Structure

```text
├── config/
│   ├── .env.example             # Master reference for all environment variables
│   ├── README.md
│   └── credentials-guide.md     # How to obtain PostgreSQL & Supabase credentials
├── docs/
│   ├── architecture.md
│   ├── database-design.md
│   └── api-documentation.md
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # Full normalized PostgreSQL schema
│   │   └── seed.ts              # Fictional demo seed script
│   ├── src/
│   │   ├── config/              # env, prisma, storage (Supabase / local fallback)
│   │   ├── data/                # shared demoSeed.ts & demoStore.ts fallback
│   │   ├── middleware/          # validation, uploads, error handler, roleContext seam
│   │   ├── modules/             # students, teachers, admin, warden, attendance, outpass,
│   │   │                        # complaints, events, announcements, marks, exams, campus
│   │   ├── utils/               # apiResponse, errors, crypto QR utilities
│   │   ├── app.ts
│   │   └── server.ts
│   └── .env.example
├── frontend/
│   ├── public/images/campus-hero.jpg
│   ├── src/
│   │   ├── components/          # ui primitives, shared badges/states, camera-only QR components
│   │   ├── context/RoleContext.tsx
│   │   ├── layouts/DashboardLayout.tsx
│   │   ├── pages/RoleSelectionPage.tsx
│   │   ├── modules/             # student, teacher, admin, warden, attendance, outpass,
│   │   │                        # complaints, events, announcements, marks, exams,
│   │   │                        # campus-services, profiles
│   │   ├── services/api.ts
│   │   └── App.tsx
│   └── .env.example
└── package.json
```

---

## Local Setup Instructions

### 1. Prerequisites
- Node.js 18+ (tested on Node 26)
- npm 9+
- PostgreSQL database (Supabase, Render PostgreSQL, or local PostgreSQL) — *optional for immediate demo preview mode*

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Configure Environment Variables
Copy the example files and fill in your credentials (see [`config/credentials-guide.md`](config/credentials-guide.md)):
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
> **Note:** If `DATABASE_URL` is left blank in development (`ENABLE_DEMO_FALLBACK=true`), the backend transparently starts in **Demo Preview Mode** using an in-memory dataset seeded from `backend/src/data/demoSeed.ts`, logs a clear startup banner, reports `"dataMode": "demo-fallback"` on `GET /api/health`, and shows an amber indicator in the UI.

### 4. Database Migrations & Seed (PostgreSQL)
Once `DATABASE_URL` is configured in `backend/.env`:
```bash
cd backend
npx prisma generate
npx prisma migrate dev --name init
npx prisma db seed
```

### 5. Start Backend & Frontend
In terminal 1:
```bash
npm run dev:backend
```
In terminal 2:
```bash
npm run dev:frontend
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api`
- Health Check: `http://localhost:5000/api/health`

---

## Deployment Guide

### Frontend (Vercel)
1. Import this repository into Vercel with **Root Directory** set to `frontend`.
2. Build Command: `npm run build` · Output Directory: `dist`.
3. Add environment variables from `frontend/.env.example` (`VITE_API_BASE_URL` pointing to your Render backend URL).

### Backend (Render)
1. Create a Web Service with **Root Directory** set to `backend`.
2. Build Command: `npm install && npx prisma generate && npm run build`.
3. Start Command: `npx prisma migrate deploy && npm start`.
4. Set environment variables (`DATABASE_URL`, `FRONTEND_URL`, `NODE_ENV=production`, `ENABLE_DEMO_FALLBACK=false`, and optional Supabase Storage keys).

---

## Documentation
- [Architecture Overview](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [REST API Documentation](docs/api-documentation.md)
- [Credentials & Configuration Guide](config/credentials-guide.md)

## Known Limitations (MVP Scope)
- **Authentication & Authorization:** Deferred to the next phase; demo role selection is not security.
- **QR Photo-Sharing:** Camera-only scanning blocks gallery image uploads, but cannot prevent photographing a displayed QR with a second device (optional Wi-Fi/geofence checks can be added later).
- **Map Coordinates:** Sample campus coordinates are fictional demo data editable by Admin.
- **Local Upload Fallback:** When Supabase Storage keys are not provided, uploaded files are stored locally under `backend/uploads/` (for development only).
