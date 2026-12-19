# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ExamGrid (exam seating & exam-day system) for Aditya University: React 19/Vite/Tailwind 4 frontend + Express/MongoDB (Mongoose) backend, all ES modules.
Full docs: `README.md`. What was done and what's next: `PROGRESS.md` (read only when needed).

## Rules
- **Never `git push`** or add a remote. Give the user the commands instead. Commit only when asked.
- Work in this folder. `Downloads\ExamSeating-main` is an old frontend-only copy.
- Keep answers short and plain; the user prefers "ok go" style steps.
- Don't send real emails while testing (no Gmail settings in dev).

## Commands
- Frontend: `npm run dev` (5173), `npm run build`, `npx eslint src`. Needs `.env` with `VITE_API_URL=http://localhost:5000`.
- Backend: `cd backend && npm run dev` (nodemon) or `npm start`. Needs `backend/.env` (`MONGODB_URI`, `JWT_SECRET` – server refuses to start without it, `EMAIL_USER`/`EMAIL_PASS`, `CORS_ORIGINS`). First run: open `/api/auth/init-admin` to create `admin`/`admin`.
- Local MongoDB (no install): `cd backend && .\node_modules\.cache\mongodb-memory-server\mongod-x64-win32-7.0.24.exe --dbpath .\.mongo-data --bind_ip 127.0.0.1` (data folder is git-ignored; binary appears after one `npm test`).
- Tests: `npm test` (root or backend) – 71 tests, `node:test`, in-memory MongoDB, no setup (first run downloads ~100 MB Mongo binary).
  - One file: `cd backend && node --test tests/examDay.test.js`
  - One test: add `--test-name-pattern="part of name"`
  - Run after any backend change. Also try `TZ=America/New_York npm test` for date code.
- Only the backend has tests; React pages are checked by hand.

## Architecture
- **Roles:** `admin`, `invigilator`, `student`. Frontend routes in `src/App.jsx` (`/dashboard/admin/*`, `/dashboard/student`, `/dashboard/invigilator`) wrapped in a role `ProtectedRoute`; admin sub-pages live under `AdminDashboard.jsx`.
- **Auth flow:** login returns an 8h JWT → stored in `sessionStorage.authSession` → `src/utils/apiAuth.js` axios interceptors add `Authorization: Bearer` and redirect to `/login` on 401. Pages call axios directly with `${import.meta.env.VITE_API_URL}/api/...`.
- **Access rules are layered in `backend/server.js`** when mounting routers, using helpers from `middleware/auth.js`: `authenticate`, `authorize(...roles)`, `adminForWrites` (GET for all, writes admin-only), `studentListOnly` (students only hit `GET /`, controller filters to own data), `selfOrAdmin` (invigilators only act on their own `facultyId`). `seatAllocationRoutes` is mounted at `/api` and sets its checks per route. Public: login, change-password, init-admin, health.
- **Backend layout:** `routes/` → `controllers/` → `models/`. `utils/dates.js` (all exam dates = 00:00 UTC of the day), `utils/mixedSeating.js` (planner used by `/api/allocate-session`), `utils/sendmail.js` + `utils/emailtemplates/` (nodemailer/Gmail).
- **Exam day** (`ExamDay.jsx` live board, `examDayController.js`): live board, invigilator help alerts (`ExamAlert`), emergency room swaps (`RoomSwap`).
- **Tests:** `backend/tests/helpers.js` `startServer()` spawns the real `server.js` on a random port against `MongoMemoryServer`; tests talk to it over HTTP.
- `samples/` has example Excel uploads (formats in README). There is no demo/mock API: the real backend is the only one.

## Conventions / gotchas
- Dates: store/compare as `yyyy-mm-dd` / 00:00 UTC; use `toUtcDay` (backend) and `excelDateToISO` (frontend `src/utils/excelDate.js`). Server timezone must not matter.
- New routes: add auth in `server.js` or the routes file, and add tests in `backend/tests/`.
- **Email is turned off** (free hosting: Render free blocks SMTP). `EMAIL_ENABLED = false` in `backend/utils/sendmail.js`; nodemailer code is commented out there and in `routes/Sendmailsroute.js`; all send endpoints answer 503 "Email sending is turned off". `/api/send-mails/counts` still works.
- One `Student` record per regNo (re-upload updates it).
- Rooms can be shared by several exams in a session (mixed seating): look up seats by room + all session exams, save attendance by the student's own exam.
- `/` is the public landing page (`src/pages/Landing.jsx`); logged-in users are redirected to `/dashboard/<role>`.
- Branding: app name and optional org name come from `src/config.js` (`VITE_ORG_NAME`; backend emails use `ORG_NAME`). No university logo in the app; `src/components/AppLogo.jsx` is the mark.
- Tailwind styling follows existing tokens (`#111827`, `#1e3a8a`, `border-gray-900/8`).
