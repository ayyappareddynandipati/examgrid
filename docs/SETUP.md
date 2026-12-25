# Setup and deployment

[Back to the README](../README.md)

## Backend settings (`backend/.env`)

| Name | Needed | What it does |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB address |
| `JWT_SECRET` | yes | signs logins and hall tickets; use a long random value |
| `PORT` | no | default 5000 |
| `CORS_ORIGINS` | when hosted | frontend addresses, separated by commas |
| `ADMIN_ID`, `ADMIN_PASSWORD` | once | used by `npm run create-admin`; the ID is `admin` by default. Remove the password afterwards |
| `ORG_NAME`, `EXAM_CELL_EMAIL` | no | name and contact address in emails |
| `STUDENT_EMAIL_DOMAIN` | no | also sends to `<register number>@<domain>` |
| `EMAIL_USER`, `EMAIL_PASS` | no | Gmail login, only if you turn email on |
| `DEMO_REFRESH_KEY`, `DEMO_TIMEZONE` | no | daily demo refresh (see below) |

## Frontend settings (`.env`)

| Name | What it does |
|---|---|
| `VITE_API_URL` | API address, without a slash at the end |
| `VITE_ORG_NAME` | optional organisation name under the app name |
| `VITE_DEMO_MODE` | `true` shows the one-click demo buttons |

Vite puts these into the build, so deploy again after changing them.

## MongoDB

Use a local install or a MongoDB Atlas cluster. Saving seats and room swaps "completely or not at all" needs a replica set. Atlas always is one. On a plain local MongoDB the app still works, but these updates run one by one.

## Hosting

- **Frontend on Vercel:** root folder of the repository. `vercel.json` sends every path to `index.html`.
- **API on Vercel:** a second project with Root Directory `backend`. It can also run on any Node host, such as Render (`render.yaml`).
- Set `CORS_ORIGINS` on the API to the frontend address, or the browser will block the requests.
- If you host your own copy, change the address in the `og:` and `twitter:` tags of `index.html`.

## Daily demo refresh

Set `DEMO_REFRESH_KEY` to a long random value. Have a scheduler such as cron-job.org send `POST /api/demo/refresh` with the header `X-Demo-Key: <that value>` three times a day, India time: 00:10, 09:05 and 14:05. Without the key the route answers 404.

It rebuilds only the demo exams (CS304, CS301, EC301, CS302, CS303, EC302) around today's date, with seats, duties and sample attendance. Only sessions that have already started get attendance and malpractice marks, so the 09:05 and 14:05 runs add them to today's sessions. Yesterday's session (CS304) always has them. It also resets the demo rooms and logins. Other exams are not touched.

Demo logins are read-only, and their password can't be changed. Do not keep real student data in a database that has public demo logins.

## Updating from the one-exam version

Early versions stored one exam on each student. After updating, run this once in `backend/`:

```bash
npm run migrate-registrations
```

It only adds registrations, and it is safe to run again.

## Project structure

```
backend/
├── app.js, server.js   Express app and start-up
├── routes/             URLs
├── middleware/         login, role checks, password guess limit
├── controllers/        logic for each area
├── models/             MongoDB collections
├── utils/              seating planner, duty checks, password rules, dates, demo data
├── scripts/            create-admin, migrate-registrations
└── tests/              automated tests
src/
├── App.jsx             routes, one dashboard per role
├── pages/              pages
├── components/         shared parts
├── hooks/, utils/      demo login, API login header, Excel dates, hall ticket PDF
public/                 fonts, icon, link preview image
samples/                example Excel files
```
