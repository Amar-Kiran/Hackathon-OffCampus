# Campus360 — Architecture Overview

Campus360 is built as a **modular monolithic full-stack web application** designed for clarity, maintainability, and a clean upgrade path to real authentication and server-enforced RBAC.

## High-Level Architecture

```mermaid
flowchart LR
  UI["React + Vite + TypeScript\n(Tailwind CSS, React Router, TanStack Query)"]
  API["Express.js REST API\n(TypeScript, Zod Validation, Modular Controllers)"]
  DB["PostgreSQL\n(Prisma ORM)"]
  ST["Storage Layer\n(Supabase Storage or Local Dev Fallback)"]
  MAP["Leaflet + OpenStreetMap"]

  UI -->|Axios / REST JSON| API
  UI --> MAP
  API --> DB
  API --> ST
```

## Role Navigation vs. Security Boundary (Important!)

- **Current Core MVP:** Opens directly onto a **Role Selection Landing Page** with four cards (`Student`, `Teacher`, `Admin`, `Warden`) — no login, signup, or authentication pages are included.
- **Role Context Headers:** The frontend sends optional `x-demo-role` and `x-demo-user-id` headers so backend modules can scope demo data (e.g., checking which student is scanning a QR code or which teacher owns a subject assignment).
- **Important Note:** Demo role selection is **not** security or authentication. `backend/src/middleware/roleContext.ts` acts as the single seam where JWT verification (`jsonwebtoken`) and database-backed RBAC will be plugged in during the next phase.

## Data Persistence & Demo Preview Mode

- Primary persistence is **PostgreSQL via Prisma ORM** (`backend/prisma/schema.prisma`).
- If `DATABASE_URL` is not yet configured and `ENABLE_DEMO_FALLBACK=true` (development only), the backend transparently starts an in-memory store initialized from `backend/src/data/demoSeed.ts` (the exact same dataset used by `prisma/seed.ts`) and reports `"dataMode": "demo-fallback"` on `GET /api/health`.
- The UI surfaces a clear amber banner whenever running in demo-fallback mode so unconfigured integrations are never misrepresented as live database persistence.

## Modular Separation

### Backend (`backend/src/modules/*`)
Each feature module separates routes, validation, business logic, and data access:
`students`, `teachers`, `admin`, `warden`, `attendance`, `outpass`, `complaints`, `events`, `announcements`, `marks`, `exams`, `campus`.

### Frontend (`frontend/src/modules/*`)
Mirrors backend modules with reusable UI primitives (`src/components/ui`, `src/components/shared`, `src/components/qr`) and a shared `DashboardLayout` whose sidebar dynamically adapts to the selected role.

## Smart Attendance QR Security Notes
- Tokens are generated using `crypto.randomBytes(32)` and stored as SHA-256 hashes.
- Server time strictly enforces the **60-second validity window**.
- **Individual QR tokens** are bound to both `sessionId` and `targetStudentId` and marked `isUsed=true` atomically on scan.
- Camera-only scanning (`html5-qrcode` live video stream, no gallery/file input) prevents image uploads from the gallery; it does not prevent photographing a displayed QR with a second device. Location/Wi-Fi validation is kept as a future enhancement.
