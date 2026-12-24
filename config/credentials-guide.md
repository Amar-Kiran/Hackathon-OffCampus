# Campus360 — Credentials & Configuration Guide

This guide explains every credential and environment variable required by Campus360, where to obtain it, whether it is frontend-safe or backend-only, and how to verify it works.

---

## Summary Table

| Variable | File | Scope | Required? | Purpose |
| --- | --- | --- | --- | --- |
| `PORT` | `backend/.env` | Backend-only | Optional (default `5000`) | HTTP port for the Express API server |
| `NODE_ENV` | `backend/.env` | Backend-only | Optional (`development`) | Controls error detail verbosity and demo fallback defaults |
| `FRONTEND_URL` | `backend/.env` | Backend-only | Recommended | Allowed CORS origin for the React frontend (comma-separated for multiple) |
| `DATABASE_URL` | `backend/.env` | **Backend-only (SECRET)** | **Required for persistence** | PostgreSQL connection string used by Prisma ORM |
| `SUPABASE_URL` | `backend/.env` | Backend-only | Optional | Supabase project URL for cloud file storage |
| `SUPABASE_SERVICE_ROLE_KEY` | `backend/.env` | **Backend-only (SECRET)** | Optional | Supabase admin/service key used only on the backend to upload/delete files in Storage |
| `SUPABASE_STORAGE_BUCKET` | `backend/.env` | Backend-only | Optional | Name of the Storage bucket (e.g. `campus360-uploads`) |
| `JWT_SECRET` | `backend/.env` | **Backend-only (SECRET)** | Future Auth Phase | Secret for signing JWTs once real login/RBAC is enabled |
| `ENABLE_DEMO_FALLBACK` | `backend/.env` | Backend-only | Optional (`true` in dev) | Allows starting in a clearly labelled in-memory demo preview mode when `DATABASE_URL` is blank |
| `VITE_API_BASE_URL` | `frontend/.env` | Frontend-safe | **Required** | Base URL of the Campus360 backend API (e.g. `http://localhost:5000/api`) |
| `VITE_MAP_TILE_URL` | `frontend/.env` | Frontend-safe | Optional | Tile server URL for Leaflet campus map (defaults to OpenStreetMap) |
| `VITE_SUPABASE_URL` | `frontend/.env` | Frontend-safe | Optional (unused in MVP) | Public Supabase project URL if client-side Supabase features are added later |
| `VITE_SUPABASE_ANON_KEY` | `frontend/.env` | Frontend-safe | Optional (unused in MVP) | Public publishable/anon key if client-side Supabase features are added later |

---

## 1. PostgreSQL Database (`DATABASE_URL`)

- **Why it is needed:** Stores all students, teachers, departments, attendance sessions, QR tokens, outpasses, complaints, events, announcements, marks, exam schedules, directory entries, campus locations, and dashboard content.
- **Where to obtain it:**
  - **Option A — Supabase (Recommended):**
    1. Create a free account at https://supabase.com and create a new project.
    2. Click **Connect** (top bar) or go to **Project Settings → Database → Connection string**.
    3. Choose **URI** (Session pooler or Direct connection).
    4. Copy the string and replace `[YOUR-PASSWORD]` with your database password.
  - **Option B — Render PostgreSQL:** Create a Postgres instance in the Render dashboard and copy its **External Database URL** (for local dev) or **Internal Database URL** (for Render backend).
  - **Option C — Local PostgreSQL:** `postgresql://postgres:yourpassword@localhost:5432/campus360?schema=public`
- **File:** `backend/.env` (**Backend-only — never expose to frontend**)
- **Local setup & verification:**
  ```bash
  cd backend
  npx prisma migrate dev --name init
  npx prisma db seed
  npm run dev
  ```
  Then open `http://localhost:5000/api/health` and confirm:
  `"dataMode": "postgresql"` and `"database": "connected"`.

---

## 2. Supabase Storage (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`)

- **Why it is needed:** Persistently stores uploaded images/attachments for complaints, event posters, announcement attachments, lost & found photos, and admin-managed campus banners. If left blank, uploads fall back to local disk (`backend/uploads/`) for local development.
- **Where to obtain it:**
  1. Open your Supabase project dashboard.
  2. Go to **Project Settings → API** (or **API Keys** in newer dashboards).
  3. Copy **Project URL** → `SUPABASE_URL` (and optionally `VITE_SUPABASE_URL`).
  4. Copy **Publishable / anon key** → `VITE_SUPABASE_ANON_KEY` (frontend-safe, reserved for future use).
  5. Copy **Secret / service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (**strictly backend-only**; never paste this in `frontend/.env`).
  6. Go to **Storage → New bucket**, name it `campus360-uploads`, and mark it **Public** (or configure signed URLs if you prefer private access) → set `SUPABASE_STORAGE_BUCKET=campus360-uploads`.
- **Verification:**
  Start the backend and check `http://localhost:5000/api/health`. Confirm `"storage": "supabase"`. Upload an image via Admin → Dashboard Content or Student → Complaints and verify it appears in your Supabase Storage bucket.

---

## 3. JWT Secret (`JWT_SECRET`)

- **Why it is needed:** Prepared for the future authentication phase when login and server-enforced RBAC are enabled. It is **not** used for login in this Core MVP.
- **How to generate one:**
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- **File:** `backend/.env` (**Backend-only**)

---

## 4. Frontend API & Map Configuration

- **`VITE_API_BASE_URL`** (`frontend/.env`, frontend-safe):
  - Local: `http://localhost:5000/api`
  - Production: `https://your-render-service.onrender.com/api`
- **`VITE_MAP_TILE_URL`** (`frontend/.env`, frontend-safe):
  - Defaults to `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` (no API key required).
  - You can swap this with any compatible tile provider (e.g., MapTiler or Carto) if needed.

---

## 5. Initial Account Credentials & Secure Rotation

- Campus360 uses **real database-backed authentication** (bcrypt password hashes + HTTP-only JWT session cookies).
- **Never** commit plaintext passwords to Git, frontend code, or API responses.
- Initial accounts from the college account register are imported via the idempotent backend script `backend/prisma/seed-credentials.ts`:
  ```powershell
  cd backend
  npx prisma generate
  npx tsx prisma/seed-credentials.ts
  ```
- To rotate/update initial accounts without editing code, point `CREDENTIALS_JSON_PATH` in `backend/.env` to a private JSON file outside Git and run `npx tsx prisma/seed-credentials.ts`.
- To force-reset existing seeded passwords during initial deployment only, set `FORCE_RESET_INITIAL_PASSWORDS=true` for a single run (then unset it).

## 6. Missing Credentials / Demo Fallback Behavior

If `DATABASE_URL` is not yet configured and `ENABLE_DEMO_FALLBACK=true` (the development default):
- The backend logs a prominent warning at startup and serves all API routes using an in-memory store seeded with the exact same fictional dataset as `backend/prisma/seed.ts`.
- `/api/health` explicitly reports `"dataMode": "demo-fallback"` so neither developers nor users mistake it for live PostgreSQL persistence.
- The frontend displays a clear amber banner noting that PostgreSQL is not connected.
- In production (`NODE_ENV=production`), set `ENABLE_DEMO_FALLBACK=false` so missing `DATABASE_URL` fails fast at startup.
