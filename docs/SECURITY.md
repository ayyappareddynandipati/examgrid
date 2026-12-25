# Security

[Back to the README](../README.md)

All rules are checked by the backend, not only hidden in the pages. They are in `backend/middleware/`, `backend/routes/` and `backend/utils/duty.js`, and the tests cover them.

## Who can do what

| Role | Can do |
|---|---|
| Not signed in | sign in, change a password (needs the current one), health check, warm-up |
| Student | read exams and rooms; read their own record, registrations, seats and hall ticket. Of the staff, they get only the name of their own invigilator |
| Invigilator | read exams, rooms and their own duties; read the students in their own room, without email addresses; mark attendance and report malpractice **for their own room and session, from 30 minutes before it starts until it ends, in India time** |
| Admin | everything, on any day |
| Demo logins | read only; every change is refused. The users list shows them only the demo accounts |

## Passwords

- Passwords are stored as bcrypt hashes.
- A user created by an admin must replace the first password. Until then, the login opens nothing else.
- A new password needs at least 8 characters. It can't be `pass123`, `admin`, the user ID or the current password. First passwords follow the same rules.
- Accounts made before this rule keep working. Only the public demo logins use `pass123`.
- After 10 wrong passwords in 15 minutes for one user ID and network address, the API answers 429. Someone who keeps changing address gets more guesses, so use strong passwords.
- An unknown user ID and a wrong password get the same answer.

## Logins

- A login token (JWT) lasts 8 hours. It is kept in `sessionStorage`, so it is gone when the tab is closed.
- The server does not start without `JWT_SECRET`. Changing it signs everyone out, and hall tickets already downloaded stop working.
- There is no default admin. `npm run create-admin` creates the first one.
- A changed password does not end other logins that are already open; they end within 8 hours.
