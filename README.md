# ExamGrid

[![CI](https://github.com/ayyappareddynandipati/examgrid/actions/workflows/ci.yml/badge.svg)](https://github.com/ayyappareddynandipati/examgrid/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Smart exam seating and live exam-day control for a college exam cell. ExamGrid handles exam schedules, seat allocation, invigilator duties, hall tickets, attendance and a live board for the day itself.

**Live demo:** https://examgrid-brown.vercel.app

The home page has one-click demo buttons. The demo is read-only, and its dates move with the calendar, so there is always an exam today.

| Role | User ID | Password | What you see |
|---|---|---|---|
| Admin | `demo-admin` | `pass123` | the exam-cell dashboard and the live board |
| Invigilator | `FAC001` | `pass123` | today's seat chart and attendance |
| Student | `CS24001` | `pass123` | exams, room, seat and hall ticket |

![Home page](docs/screenshots/landing.png)

| Live exam-day board | Seat allocation | Invigilator (phone) |
|---|---|---|
| ![Live board](docs/screenshots/exam-day.png) | ![Seat allocation](docs/screenshots/seat-allocation.png) | ![Invigilator on a phone](docs/screenshots/invigilator-mobile.png) |

## Highlights

- **Mixed seating** – seats several exams together and keeps students with the same paper apart.
- **Live exam-day board** – every room's attendance, malpractice reports and help requests, refreshed every 10 seconds.
- **Emergency room swap** – moves students, seats, duty and attendance to a free room in one step.
- **Hall ticket with a signed QR code** – invigilators scan it at the door; fake codes and wrong rooms are refused.
- **Safe seat changes** – saved completely or not at all, with MongoDB transactions.
- **Access rules on the server** – invigilators can mark only their own room, and only on the exam day.
- **Excel in and out** – bulk uploads of rooms, exams, students, staff and logins.
- **Tested** – 180 backend tests run the real server against a temporary MongoDB.

## How it works

```mermaid
flowchart LR
  A[Admin] --> W
  I[Invigilator] --> W
  S[Student] --> W
  W["React app<br/>(Vite, Tailwind CSS)"] -->|"REST API + JWT"| B["Express API"]
  B --> R["Login and role checks"]
  R --> P["Seating planner, duties,<br/>attendance, live board"]
  P --> D[(MongoDB)]
```

1. The admin adds rooms and exams, uploads students, then allocates seats and invigilators.
2. Students see their room and seat, and download a hall ticket.
3. On the exam day, invigilators scan tickets and mark attendance, from 30 minutes before the session until it ends.
4. The exam cell follows every room on the live board and answers help requests.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, Vite 6, Tailwind CSS 4, React Router 7, axios, SheetJS, jsPDF |
| Backend | Node.js, Express 4, MongoDB with Mongoose 9, JWT, bcryptjs |
| Tests and CI | node:test, mongodb-memory-server, ESLint, GitHub Actions |
| Hosting | Vercel (frontend and API), MongoDB Atlas |

## Run it on your computer

You need Node.js 20.19 or newer and a MongoDB database (local or Atlas).

```bash
# 1. API
cd backend
npm install
cp .env.example .env      # fill in MONGODB_URI, JWT_SECRET and ADMIN_PASSWORD
npm run create-admin      # creates the first admin, once
npm run dev               # http://localhost:5000

# 2. Frontend, in a second terminal at the project root
npm install
cp .env.example .env
npm run dev               # http://localhost:5173
```

`samples/` has an example Excel file for every upload. See [Setup and deployment](docs/SETUP.md) for all the settings.

## Tests

```bash
npm --prefix backend test   # backend tests; no database needed
npm run lint
npm run build
```

The first run downloads a MongoDB binary, which can take a few minutes. GitHub Actions runs the same three commands on every push to `main` and every pull request.

## More documentation

- [Features](docs/FEATURES.md): what each role can do, and how seating and the exam day work
- [Setup and deployment](docs/SETUP.md): settings, hosting, demo data and project structure
- [API](docs/API.md): every endpoint and who can call it
- [Security](docs/SECURITY.md): logins, passwords and access rules
- [Excel formats](docs/EXCEL.md): columns and dates for each upload

## Known limits

- Email sending is turned off, because free hosting can block it. The code is still there.
- The QR code proves the ticket is real, not who holds it. The invigilator still checks the ID card.
- The camera scanner needs HTTPS or `localhost`.
- Automated tests cover the backend. The React pages are checked by hand.

## License

[MIT](LICENSE) © 2026 Ayyappa Reddy Nandipati. The fonts in `public/fonts` (Inter and IBM Plex Mono) use the SIL Open Font License.
