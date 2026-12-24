# Campus360 Configuration Folder

This directory documents every environment variable and external credential used by Campus360.

## Files

- `.env.example` — Consolidated reference listing both backend and frontend variables.
- `credentials-guide.md` — Step-by-step instructions explaining where to obtain each credential, which `.env` file it belongs in, and how to verify the integration.

## Quick Setup

1. Copy `backend/.env.example` to `backend/.env` and fill in `DATABASE_URL` (and optional Supabase Storage keys).
2. Copy `frontend/.env.example` to `frontend/.env` and adjust `VITE_API_BASE_URL` if your backend runs on a different port/domain.
3. Never commit `backend/.env` or `frontend/.env`. Both are excluded in `.gitignore`.
4. Never place `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, or `JWT_SECRET` in any frontend variable (`VITE_*`).
