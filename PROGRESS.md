# Progress log and roadmap

Last updated: 19 Dec 2026. Current state: **all features below work and are tested locally. Not deployed, not pushed.**

## Status at a glance

| Area | State |
|---|---|
| Code | Staged in a local git repo, **no commit, no remote** |
| GitHub | Empty private repo created: https://github.com/ayyappareddynandipati/exam-seating (user pushes it themselves) |
| Tests | 71 backend tests pass (`npm test`), also in US time zone |
| Build / lint | Frontend build and lint clean; backend has 7 harmless lint warnings (unused variables, original code) |
| Deploy | Not done. Plan: Vercel (frontend) + Render (backend, `render.yaml`) + MongoDB Atlas M0 + Gmail app password |
| Emails | Never tested with real Gmail settings |

## What was done

### 1. Project set-up
- Merged the newest frontend, the real backend (from the zip) and the demo API into this folder.
- 2026-12-19: Removed the demo API (`backend-mock/`); the real backend is the only API now. Local dev uses the tests' cached `mongod` with data in `backend/.mongo-data/`.
- Wrote the README, `.env.example` files, `render.yaml`, `vercel.json` and sample Excel files (`samples/`).

### 2. Security
- Login now gives a JWT (8 h). Every API route checks it. Students see only their own data; invigilators only their own duties; admin everything.
- Frontend sends the token automatically and goes back to login when it expires.

### 3. Bugs found and fixed
- Exam dates from Excel saved as **1899** (text dates) or a day off (time zone). Now one date helper on each side; dates stored as 00:00 UTC.
- Room upload rejected **ground floor (0)** and "Drawing Hall".
- Exam bulk upload needed a MongoDB replica set (transaction removed).
- Invigilator page showed "No assignment" in India time (double date conversion).
- Invigilator stuck on "No assignment found" with no way to change date/session (pickers added).
- Student lookup was case-sensitive on register number.
- "Conflicting Exams" listed the selected exam itself; same-session checks used the server's time zone.
- Single-exam seating used an un-imported date function (worked only by accident).

### 4. New features
- **Exam day (live) board** – admin sees every room in a session, refreshes every 10 s, chime + pop-up for new help requests.
- **Invigilator help button** – one tap for answer sheets / student unwell / malpractice / question paper / relief / other; status shown back to the invigilator.
- **Emergency room swap** – move a room's students, invigilator, attendance and open alerts to the nearest free room; students and invigilator see the change automatically.
- **Mixed seating** – seat several exams of one session together, alternating papers so no one sits beside or behind the same paper.
- **Automated tests** – `backend/tests/` (API, access rules, dates, exam day, mixed seating).

## Still to check (needs the user)
1. **Emails** with a real Gmail app password (Notify students/faculty, absentee/malpractice notices).
2. **Deployment** on Render + Vercel + Atlas. Note: Render's free plan may block email ports; if mails fail only there, switch to an email API (Brevo/Resend).
3. Real phones (only tested at phone size in a desktop browser).
4. Large numbers (hundreds of students): pages load everything at once and may get slow.

## Future work (suggested order)
1. **Printable PDFs** – door seating chart per room, attendance sheet with signature column, hall tickets.
2. **QR hall tickets + QR attendance** – invigilator scans the student's QR; flags wrong room/seat.
3. **Fair invigilator duty points** – balance duties, no back-to-back sessions, unavailable days.
4. **Answer-script tracking** – count scripts per room, QR on bundles, scan each hand-over.
5. **Malpractice-aware seating** – spread out / front-row students with past reports.
6. Reminders the day before (email), "add to calendar", Telugu/Hindi, activity log, reports.
7. Housekeeping: frontend tests, clean backend lint warnings, remove noisy `console.log`s, room-swap as one transaction (needs Atlas replica set).

## How to start a new chat cheaply
Open Claude Code **in this folder** (`Downloads\ExamSeating-final`). `CLAUDE.md` loads automatically.
Then say what you want in one line, for example:
- "Read PROGRESS.md, then build printable PDFs (future work #1)."
- "Help me deploy: Render + Vercel + Atlas."
- "Test emails with my Gmail settings."

No need to ask for the whole project to be explained again.
