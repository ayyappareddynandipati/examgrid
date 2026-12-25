# API

[Back to the README](../README.md)

Send the login token with every request: `Authorization: Bearer <token>`. Routes marked "public" don't need it. See [Security](SECURITY.md) for the rules behind the "Who" column.

| Area | Endpoint | Who |
|---|---|---|
| Health | `GET /api/health`, `/warm` (opens the database connection early) | public |
| Overview | `GET /api/stats` (numbers of rooms, exams and students) | admin |
| Login | `POST /api/auth/login`, `/change-password`, `/logout` | public |
| Users | `POST /api/auth/add`, `/add-multiple`, `GET /api/auth/export-users` | admin |
| Rooms | `GET /api/rooms`, `/api/rooms/:id` | everyone signed in |
| | `POST /api/rooms`, `/bulk`, `PUT` and `DELETE /api/rooms/:id`, `GET /api/room-availability` | admin |
| Exams | `GET /api/exam-schedules`, `/:id` | everyone signed in |
| | `POST /api/exam-schedules`, `/bulk`, `PUT` and `DELETE /:id` | admin |
| Students | `GET /api/students` | admin; a student gets only their own record |
| | `POST /api/students`, `/bulk`, `PUT` and `DELETE /:id` | admin |
| Registrations | `GET /api/registrations?examId=` | admin; a student gets only their own |
| | `DELETE /api/registrations/:id` | admin |
| Student page | `GET /api/my-exams`, `GET /api/hall-ticket` | student |
| Seats | `GET /api/allocations?examId=` | admin; a student gets only their own |
| | `POST /api/allocate-seats`, `/allocate-session`, `/notify-students`, `DELETE /api/allocations/:id`, `/exam/:examId` | admin |
| Duties | `GET /api/faculty-allocations`, `/:id` | admin; an invigilator gets only their own |
| | `GET /api/faculty-allocations/staff` (people with an invigilator login) | admin |
| | `POST /api/faculty-allocations/replace` (all duties of one session, saved completely or not at all) | admin |
| | `POST /api/faculty-allocations`, `/notify`, `PUT` and `DELETE /:id` | admin |
| Attendance | `GET /api/attendance/invigilator/:facultyId`, `/report/:facultyId` | admin, or that invigilator |
| | `POST /api/attendance/mark-attendance`, `/report-malpractice` | admin at any time; an invigilator for their own room, from 30 minutes before the session until it ends |
| | `POST /api/attendance/scan` | invigilator on duty; looks up a ticket and saves nothing |
| Exam day | `GET /api/exam-day/board`, `/swap-options`, `POST /swap`, `PATCH /alerts/:id` | admin |
| | `POST /api/exam-day/alerts`, `GET /alerts/mine` | invigilator, admin |
| Mail | `POST /api/send-mails/counts` | admin |
| | `POST /api/send-mails`, `/absentees`, `/malpractice` | admin; answers 503 while email is off |
| Demo | `POST /api/demo/refresh` | needs the `X-Demo-Key` header |

## How seats are allocated (`POST /api/allocate-seats`)

1. Take the active students registered for the exam, sorted by register number. Stop if any of them has another exam in the same session.
2. Take the active rooms of the chosen type, smallest first, and leave out rooms already used in that session.
3. Refuse if there are not enough seats. Otherwise fill the rooms in order: `A1`–`A10`, `B1`–`B10`, and so on.
4. Replace the exam's earlier seats in one transaction.

`POST /api/allocate-session` takes `{ examIds, roomType }` and does the same for several exams with [mixed seating](FEATURES.md#mixed-seating).
