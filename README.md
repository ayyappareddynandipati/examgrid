# ExamGrid – Smart seat allocation & live exam-day control

ExamGrid is a full-stack web app that runs university exams end to end: exam schedules, automatic seat allocation, invigilator duties, attendance in the exam hall, and a live control board for the exam cell on the day itself. Built for university exam-cell workflows; the organisation name is a setting (`VITE_ORG_NAME`, `ORG_NAME`), so the app is not tied to any single college.

**Live demo:** https://examgrid-brown.vercel.app

**Try it** – the landing page has one-click demo buttons, and the demo data moves with the calendar, so there is always an exam today:

| Sign in as | User ID | Password | You'll see |
|---|---|---|---|
| Admin (view only) | `demo-admin` | `pass123` | the whole admin dashboard and live board; changes are blocked |
| Student | `22A91A0501` | `pass123` | today's hall ticket: room, seat and invigilator (view only) |
| Invigilator | `FAC001` | `pass123` | today's seat chart for both sessions (view only) |

![Landing page](docs/screenshots/landing.png)

## Highlights

- **Mixed-seating planner** – seats several exams together so no student sits beside or behind someone writing the same paper (checkerboard placement, explains any unavoidable clashes).
- **Live exam-day board** – every room's students, absentees and malpractice reports, refreshed every 10 seconds, with one-tap help requests from invigilators.
- **Emergency room swap** – moves students, seat numbers, invigilator duty and recorded attendance to a free room in one step, suggesting the nearest room that fits.
- **Role-based access** – admin, invigilator and student logins with JWT; every API route checks the role, and invigilators and students only see their own data.
- **Excel in, Excel out** – bulk upload of rooms, exams, students, staff and users; flexible date parsing that gives the same result in every time zone.
- **Tested** – 85 automated backend tests run the real server against an in-memory MongoDB.
- **Responsive** – works on phones, so invigilators can mark attendance in the hall.

| Live exam-day board | Seat allocation | Invigilator (phone) |
|---|---|---|
| ![Exam-day board](docs/screenshots/exam-day.png) | ![Seat allocation](docs/screenshots/seat-allocation.png) | ![Invigilator on a phone](docs/screenshots/invigilator-mobile.png) |

This folder holds the whole project:

| Folder | What it is |
|---|---|
| `/` (root) | React frontend |
| `backend/` | The API: Node.js, Express and MongoDB |

## Features

### Admin (`/dashboard/admin`)
- **Home** – totals for rooms, exams and students.
- **Exam day (live)** – the exam cell's control room during an exam session (see [Exam-day control](#exam-day-control)).
- **Manage Rooms** – add, edit and delete rooms; import and export Excel.
- **Exam Schedules** – add, edit and delete exams; import and export Excel.
- **Allocate Seats** – upload students from Excel, pick an exam and a room type, and allocate seats. Before calling the server, the page checks that eligible students (same department, semester and subject code, and active) fit into the rooms free at that date and session. Allocations can be cleared or exported to Excel.
- **Mixed seating** – on the same page, seat several exams of one session together in shared rooms, alternating papers so no one sits beside or behind a student writing the same paper (see [Mixed seating](#mixed-seating)).
- **Allocate Faculty** – upload a staff list from Excel, then assign invigilators to each room that has students, automatically or by hand.
- **Add User** – create logins one at a time or in bulk from Excel.
- **Send Mails** – for a chosen exam date and session, see how many students were absent or reported for malpractice. (Sending the notices by email is turned off; see [Known limitations](#known-limitations).)

### Student (`/dashboard/student`)
- Today's exam with room, seat and invigilator, plus upcoming and past exams.
- A "Find your exam hall" guide: opens with the student's own room, block and floor plus walking directions, and finds any building (tap or type) or room number. Directions come from `src/components/Data/roomData.json` (no AI).

### Invigilator (`/dashboard/invigilator`)
- The assigned room and its student list.
- Mark students present or absent, and report malpractice with a description.
- Export the attendance report to Excel.
- One-tap **help requests** to the exam cell, and an automatic notice if the exam is moved to another room.

## Mixed seating

Seating each exam in its own rooms puts students writing the same paper side by side. On the **Seat allocation** page, when other exams share the selected exam's date and session, a **Mixed seating** panel lists them. Tick the papers to combine and press **Seat N papers together**.

- Seats are filled in rows of ten (A1–A10, B1–B10, …). Each seat gets the paper with the most students left that differs from the seat to its left and the seat in front, so two equal papers form a checkerboard.
- When the papers are uneven, spare seats are left empty rather than seating two students of the same paper together. If that needs one more room, one more room is used.
- If there is no way to avoid it (too few seats), everyone is still seated and the result says how many same-paper pairs sit next to each other.
- The result lists each room with how many students of each paper it holds. Running it again replaces the earlier seating of those exams.

One faculty team is assigned per room (the Faculty duty page already counts every student in a room). The invigilator of a shared room sees all its students, each seat card shows the paper code, and attendance is saved against each student's own exam.

## Exam-day control

Most exam tools stop once seats are planned. This app also runs the exam day itself.

**Live board (admin → Exam day).** Pick a date and session. Every room in use is shown with its exam, invigilators, student count, absentees and malpractice reports. The page refreshes every 10 seconds; new help requests pop up with a chime, and rooms that need help are outlined in red and listed first.

**Help requests (invigilator page).** Buttons for *Need answer sheets*, *Student unwell*, *Malpractice*, *Question paper issue*, *Need relief* and *Other*, with an optional note. The request carries the invigilator's room automatically. The exam cell marks it *On my way* or *Resolved*, and the invigilator's phone shows the new status within 15 seconds. Tapping the same button twice within two minutes doesn't send a second request.

**Emergency room swap.** On the live board, *Move to another room* lists the free rooms that can seat everyone, nearest first: same block, then closest floor, then smallest room that fits. Confirming moves, in one step:
- every student, keeping their seat numbers;
- the invigilator duty;
- attendance and malpractice already recorded;
- any open help requests.

The student page then says *"Your room has changed: go to A102, not A101"* with the reason. The invigilator's page switches to the new room by itself. Every swap is logged on the board.

Swaps are not emailed. If students may not check the site, announce the change as well. The swap's database updates are not one transaction. If the server crashed in the middle of a swap (very unlikely, it takes a fraction of a second), part of the move could be left undone; check the live board and fix the invigilator duty on the Faculty duty page if needed.

## Workflow

```
Admin:        add rooms → add exam schedule → upload students → allocate seats
              → allocate faculty
Student:      log in → see room and seat → tap "Find my hall" for directions
Invigilator:  log in → see room → mark attendance / report malpractice
Admin:        exam day → live board, help requests, room swaps
```

### Auto faculty allocation rule

Staff are shuffled at random, and no one is given two rooms in the same slot. Each room gets staff according to how many students it holds:

| Students in room | Faculty | Lab technicians |
|---|---|---|
| up to 24 | 1 | 0 |
| 25–36 | 1 | 1 |
| more than 36 | 1 | 2 |

A staff member counts as a lab technician when `designation` contains "lab" or "technician", and as faculty when it contains "faculty".

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS 4, React Router 7, axios, SheetJS (Excel), framer-motion, lucide-react |
| Backend | Node.js, Express, MongoDB with Mongoose 9, JWT (jsonwebtoken), bcryptjs |
| Testing | node:test, mongodb-memory-server (85 tests) |
| Hosting | Vercel (frontend & serverless API) or Render (API), MongoDB Atlas (database), on free plans |

## Getting started

Requirements: Node.js 18 or newer.

### 1. Start the backend

Needs a MongoDB: a local install, a MongoDB Atlas cluster, or the MongoDB binary the tests download (after one `npm test`; use the `mongod-…exe` file you find in that folder):

```bash
cd backend
.\node_modules\.cache\mongodb-memory-server\mongod-x64-win32-<version>.exe --dbpath .\.mongo-data --bind_ip 127.0.0.1
```

Then, in another terminal:

```bash
cd backend
npm install
cp .env.example .env    # then fill in MONGODB_URI and JWT_SECRET
npm run dev             # or: npm start
```

Open `http://localhost:5000/api/auth/init-admin` once to create the `admin` / `admin` account, then change its password.

### 2. Start the frontend

```bash
npm install
cp .env.example .env    # VITE_API_URL=http://localhost:5000 (no trailing slash)
```

```bash
npm run dev       # dev server at http://localhost:5173
npm run build     # production build to dist/
npm run preview   # serve the production build
npm run lint      # ESLint
```

## Deployment

The frontend is set up for **Vercel**. `vercel.json` sends every path to `index.html` so client-side routes work on refresh. Set `VITE_API_URL` in the Vercel project's environment variables. Because Vite builds it into the bundle, redeploy after changing it.

The backend can run on **Vercel** (`backend/vercel.json` + `backend/api/index.js`, Root Directory: `backend`) or any Node host such as Render (`render.yaml`). Set `CORS_ORIGINS` to the frontend address (e.g. `https://examgrid-brown.vercel.app`), or the browser's CORS check will block requests.

**Daily demo refresh (optional).** Set `DEMO_REFRESH_KEY` to a long random value and have a scheduler (e.g. cron-job.org) send `POST /api/demo/refresh` once a day with the header `X-Demo-Key: <that value>`. It rebuilds only the demo exams (CS301, EC301, CS302, CS303, EC302) around today's date in `DEMO_TIMEZONE` (default `Asia/Kolkata`): a mixed-seating session this forenoon, one this afternoon and two on the following days, with seats and invigilators assigned. Attendance, help requests and room swaps on those exams are cleared, and the demo logins are reset to `pass123`. Other exams are not touched. Without the key the route answers 404.

**Demo logins.** Set `VITE_DEMO_MODE=true` on the frontend to show one-click demo buttons on the landing and login pages. All demo accounts are **read-only** and can't change their password: the backend refuses every request from them except reads (GET, plus `POST /api/send-mails/counts`), so visitors can explore every role without changing anything. Keep real student data out of a database that has public demo logins.

## Excel import formats

The first sheet of the workbook is read. Column headers:

| Import | Columns |
|---|---|
| Rooms | `room_no`, `floor_no` (`0` = ground floor), `block`, `capacity`, `room_type` (`Classroom`, `Lab` or `Drawing Hall`; case and spaces don't matter) — all required |
| Exam schedules | `date`, `time` (`FN` or `AN`), `subject`, `subjectCode`, `department`, `semester`, `type` (`regular` or `supply`) |
| Students | `name`, `regNo`, `department`, `semester`, `examDate` (required), plus `email`, `subject`, `subjectCode`, `type`. Common alternatives such as `Name`, `Register Number`, `Dept` and `Sem` are accepted too. **`examDate` must equal the exam's date** or the server skips the student during allocation, and `subjectCode` must match the exam's when the exam has one. |
| Users | `userId`, `name`, `password`, `role` (`student`, `invigilator` or `admin`) |
| Faculty | `facultyId`, `facultyName`, `email`, `designation` (`faculty` or `lab technician`) |

**Dates** (`date`, `examDate`) can be real Excel date cells or text in `yyyy-mm-dd`, `dd-mm-yyyy`, `dd/mm/yyyy`, `dd.mm.yyyy` or `21 Dec 2026` form. An ambiguous `05/06/2026` is read **day first** (5 June). The exam upload stops and names any row whose date it can't read. All exam dates are stored as 00:00 UTC of that day, so they come out the same whatever time zone the server or browser is in.

### Sample files

`samples/` has a working example of each upload. Uploaded in this order on an empty database, they produce a complete exam setup (21–22 Dec 2026):

1. `users.xlsx` → **Users → Bulk Upload** (5 logins, password `pass123`)
2. `rooms.xlsx` → **Rooms → Upload Excel** (includes a ground-floor room and a drawing hall)
3. `exams.xlsx` → **Exam schedules → Upload Excel** (shows the three accepted date styles)
4. `students.xlsx` → **Seat allocation → Upload Students**, then allocate each exam
5. `faculty.xlsx` → **Faculty duty → Upload Faculty**, pick 21 Dec 2026 / FN, then **Smart Allocate**

All names and emails in them are made up (`@example.com`). Copy a file and replace its rows to prepare real data.

## Project structure

```
backend/
├── server.js                # Express app, CORS, MongoDB connection
├── models/                  # Room, ExamSchedule, Student, SeatAllocation,
│                            # FacultyAllocation, Attendance, users (index.js)
├── controllers/             # logic for each area (seat allocation, auth, ...)
├── routes/                  # URL → controller mapping; Sendmailsroute.js sends notices
├── middleware/auth.js       # login (JWT) check and role rules for every route
├── utils/                   # dates.js (exam dates), mixedSeating.js (planner), sendmail.js, email templates
│                            # (controllers/examDayController.js: live board, swaps, alerts)
└── tests/                   # automated tests (npm test)
src/
├── App.jsx                  # routes (pages load on demand), splash screen, role-based protected routes
├── main.jsx                 # entry point, wraps the app in ToastProvider
├── components/
│   ├── Login.jsx            # role and ID/password login
│   ├── ChangePassword.jsx
│   ├── Sidebar.jsx          # admin navigation
│   ├── ChatBot.jsx          # campus directions bot
│   ├── InvigilatorHelp.jsx  # help buttons; notices room swaps
│   ├── MixedSeatingPanel.jsx # seat several exams together
│   └── Data/roomData.json   # directions to each building (bhavan)
├── pages/
│   ├── AdminDashboard.jsx   # admin sub-routes
│   ├── ExamDay.jsx          # live exam-day board and room swap
│   ├── Home.jsx, ManageRooms.jsx, ExamSchedules.jsx,
│   │   AllocateSeats.jsx, AllocateFaculty.jsx, AddUsers.jsx, SendMails.jsx
│   ├── StudentDashboard.jsx
│   ├── InvigilatorDashboard.jsx
│   ├── ToastProvider.jsx    # app-wide toast notifications
│   └── splash.jsx
└── utils/
    ├── apiAuth.js           # adds the login token to API calls; logs out on expiry
    ├── examDay.js           # help request types and date helpers
    ├── excelDate.js         # reads dates from Excel uploads
    └── seatAllocation.js    # local seating helper (not used; the server allocates)
samples/                     # example spreadsheets for every upload
```

## Backend API

The frontend calls these endpoints under `VITE_API_URL`:

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `/change-password`, `/add`, `/add-multiple` |
| Rooms | `GET/POST /api/rooms`, `PUT/DELETE /api/rooms/:id`, `POST /api/rooms/bulk`, `GET /api/room-availability` |
| Exams | `GET/POST /api/exam-schedules`, `PUT/DELETE /api/exam-schedules/:id`, `POST /api/exam-schedules/bulk` |
| Students | `GET /api/students`, `POST /api/students/bulk` |
| Seating | `POST /api/allocate-seats`, `POST /api/allocate-session` (mixed: `{ examIds, roomType }`), `GET /api/allocations[?examId=]`, `DELETE /api/allocations/exam/:examId`, `POST /api/notify-students` |
| Faculty | `GET/POST /api/faculty-allocations`, `PUT/DELETE /api/faculty-allocations/:id`, `POST /api/faculty-allocations/bulk`, `/clear`, `/notify` |
| Attendance | `GET /api/attendance/invigilator/:facultyId`, `GET /api/attendance/report/:facultyId`, `POST /api/attendance/mark-attendance`, `/report-malpractice` |
| Mail | `POST /api/send-mails/counts`, `POST /api/send-mails/:type` |
| Exam day | `GET /api/exam-day/board`, `GET /api/exam-day/swap-options`, `POST /api/exam-day/swap`, `POST /api/exam-day/alerts`, `GET /api/exam-day/alerts/mine`, `PATCH /api/exam-day/alerts/:id` (all take `date=yyyy-mm-dd` and `time=FN` or `time=AN`) |

The real backend (`backend/`) is Node.js, Express and MongoDB (Mongoose), with bcrypt-hashed passwords and JWT login tokens (see [Access control](#access-control)). It reads `MONGODB_URI`, `JWT_SECRET` and `PORT` (default 5000). Its CORS list allows `http://localhost:5173` plus any URLs in `CORS_ORIGINS` (comma-separated). `GET /api/auth/init-admin` creates an `admin` / `admin` account.

### How the server allocates seats (`POST /api/allocate-seats`)
1. Picks students with the exam's department and semester, active, with a matching `subjectCode` and the same `examDate`, sorted by `regNo`, with duplicates removed.
2. Takes active rooms of the chosen type, smallest capacity first, and drops any room already used by another exam in the same date and session.
3. Rejects the request if total capacity is too small; otherwise deletes any existing allocation for that exam.
4. Fills rooms in order, numbering seats in rows of ten: `A1`–`A10`, `B1`–`B10`, and so on.

## Tests

```bash
cd backend
npm install
npm test        # or `npm test` from the project root
```

This starts the real backend against a temporary in-memory MongoDB, so no database or `.env` is needed. The first run downloads a MongoDB binary (about 100 MB) and can take a minute.

- `backend/tests/api.test.js` covers logins, the access rule for each role, room, exam and student uploads, seat allocation, and the room conflicts between exams in the same session.
- `backend/tests/examDay.test.js` covers the live board, help requests and emergency room swaps.
- `backend/tests/mixedSeating.test.js` and `mixedSession.test.js` cover the mixed-seating planner and endpoint, including the invigilator view of a shared room.
- `backend/tests/dates.test.js` covers the date formats the uploads accept.

Run the tests after any backend change.

## Known limitations

- **Email sending is turned off** so the app can run on free hosting (Render's free plan blocks Gmail SMTP). The sending code is commented out in `backend/utils/sendmail.js` and `backend/routes/Sendmailsroute.js`; the notify buttons show "Email sending is turned off". To turn it back on, follow the note at the top of `backend/utils/sendmail.js`.

- `change-password` and `init-admin` are public by design: the first checks the current password, and the second only works while no `admin` account exists. Change the `admin` password right after setup.
- Automated tests cover the backend only; the React pages are checked by hand.
- Not yet tested: sending real emails, which needs Gmail settings. Excel uploads of all five kinds, Smart Allocate and the faculty export were tested in the browser.

## Access control

Login returns a JWT, valid for 8 hours. The frontend stores it in `sessionStorage`, and `src/utils/apiAuth.js` sends it as `Authorization: Bearer <token>` on every request. When the token is missing or expired, the frontend goes back to the login page. `JWT_SECRET` must be set, or the server refuses to start.

| Who | Can do |
|---|---|
| Not logged in | `POST /api/auth/login`, `/change-password`, `GET /api/health`, `/api/auth/init-admin` |
| Student | Read exams, rooms and faculty allocations; `GET /api/students` and `GET /api/allocations` return **only their own** record and seats |
| Invigilator | All student read access, plus attendance, malpractice and help requests **for their own `facultyId` only** |
| Admin | Everything: all writes, seat and faculty allocation, user management, emails, attendance for anyone, the live board and room swaps |

These rules are enforced in `backend/middleware/auth.js` and on each route in `backend/server.js` and `backend/routes/`.
