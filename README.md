# Department of Artificial Intelligence — Attendance Management System

A full-stack, production-ready college attendance management system built with **HTML5, CSS3, JavaScript, Bootstrap 5, Node.js, Express.js, and MongoDB (Mongoose)**.

## Features & Architecture

- **3rd Year Only (3 Sections, 216 Students)**:
  - `III-A`: `24A31A4301`–`24A31A4366` (66) + `25A35A4301`–`25A35A4306` (6 lateral) = 72 students
  - `III-B`: `24A31A4367`–`24A31A43D2` (66) + `25A35A4307`–`25A35A4312` (6 lateral) = 72 students
  - `III-C`: `24A31A43D3`–`24A31A43J8` (66) + `25A35A4313`–`25A35A4318` (6 lateral) = 72 students
- **5 Role-Based Access Levels** (enforced on backend via JWT + middleware):
  - `ADMIN`: Create/manage user accounts, assign roles & sections, register/import students.
  - `CR` / `GR`: Bulk 2-character suffix entry (`D3, D5, ...`) with live full roll number preview, explicit review of all 72 students (`Not Marked` until confirmed), and one-time daily finalization for their assigned section only.
  - `TEACHER`: View/submit attendance across all 9 sections, correct finalized records with mandatory reason, view student history & percentages, and inspect immutable audit logs.
  - `HOD`: Real-time department-wide KPIs from MongoDB, year-wise comparisons, clickable section absentee lists, date/year/section filters, daily reports, and CSV/Excel (`.xlsx`) exports.
- **Security**:
  - `bcryptjs` password hashing (cost 12), HttpOnly JWT cookies + Bearer token support, `helmet` security headers, login rate-limiting (`express-rate-limit`), input validation (`express-validator`), and immutable `AuditLog` collection.
- **Timezone & Transactions**:
  - Consistent server-side `Asia/Kolkata` (IST) dates (`YYYY-MM-DD`).
  - Unique MongoDB index `{ student: 1, date: 1, session: 1 }` preventing duplicate submissions, with optional multi-document MongoDB transactions on replica sets.

---

## Project Structure

```text
├── backend/
│   ├── config/          # constants, env, MongoDB connection & transaction helper
│   ├── controllers/     # auth, user, section, student, attendance, hod
│   ├── middleware/      # JWT auth, role/section scope, rate limit, validation, error handler
│   ├── models/          # User, Section, Student, Attendance, AuditLog
│   ├── routes/          # REST API route definitions
│   ├── scripts/         # seed.js & importStudents.js
│   ├── services/        # business logic, HOD aggregations, CSV/Excel export
│   ├── tests/           # End-to-end integration test suite
│   ├── utils/           # IST date utils, roll suffix parser, AppError
│   ├── validators/      # express-validator chains
│   ├── app.js           # Express app & static frontend serving
│   └── server.js        # Entry point
├── frontend/
│   ├── css/styles.css
│   ├── js/              # api.js, ui.js, layout.js, role dashboards
│   ├── index.html       # Login
│   ├── cr-gr.html       # CR/GR Attendance Workflow
│   ├── teacher.html     # Teacher Corrections, Student History, Audit Logs
│   ├── hod.html         # HOD Analytics & Reports
│   ├── admin.html       # Admin Console
│   ├── profile.html     # Profile & Change Password
│   └── unauthorized.html
├── .env.example
└── package.json
```

---

## Setup Instructions

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure MongoDB Atlas Environment**:
   Copy `.env.example` to `.env` and paste your MongoDB Atlas connection string into `MONGODB_URI`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/ai_attendance_db?retryWrites=true&w=majority&appName=Cluster0
   JWT_SECRET=your_strong_64_char_secret
   ```
   Make sure your IP address is whitelisted in **MongoDB Atlas → Network Access**.

3. **Seed Sections, Default Users, and 216 III-Year Students** into MongoDB Atlas:
   ```bash
   npm run seed
   ```

   **Default Seeded Accounts** (change passwords immediately in production; all use `Password@123`):
   - Admin: `admin`
   - HOD: `hod`
   - Class Teacher (Seshu Madam): `seshu`
   - Teacher: `teacher1`
   - CR / GR (III-A): `cr_3a`, `gr_3a`
   - CR / GR (III-B): `cr_3b`, `gr_3b`
   - CR / GR (III-C): `cr_3c`, `gr_3c`

4. **Start the Server**:
   ```bash
   npm start
   # or for development:
   npm run dev
   ```
   Open `http://localhost:5000`.

5. **Run End-to-End Tests**:
   ```bash
   npm test
   ```

---

## REST API Documentation

- `POST /api/auth/login` — Authenticate with `identifier` + `password`
- `POST /api/auth/logout` — Clear auth cookie
- `GET /api/auth/me` — Get current authenticated user
- `PATCH /api/auth/change-password` — Update password
- `GET /api/users` | `POST /api/users` | `PATCH /api/users/:id` — Admin user management
- `GET /api/sections` — List authorized sections
- `GET /api/students` | `POST /api/students` | `POST /api/students/import` — Student roster & Admin import
- `POST /api/attendance/preview` — Validate 2-char suffixes & preview 72-student roster
- `POST /api/attendance/submit` — Atomically finalize all 72 students for a date/session
- `GET /api/attendance/section?sectionCode=III-A&date=YYYY-MM-DD` — Fetch section attendance sheet
- `PATCH /api/attendance/:attendanceId/correct` — Teacher correction with mandatory reason
- `GET /api/attendance/student/:rollNumber` — Student attendance history & percentage
- `GET /api/attendance/audit-logs` — Immutable audit log viewer
- `GET /api/hod/overview` — Department-wide, year-wise, and section-wise statistics
- `GET /api/hod/sections/:sectionCode/absentees` — Absent student list for a section & date
- `GET /api/hod/daily-report` — Date-range daily summary
- `GET /api/hod/export/csv` | `GET /api/hod/export/excel` — Downloadable reports

---

## Production Deployment Notes

- Set `NODE_ENV=production` and a cryptographically random 64+ character `JWT_SECRET`.
- Use MongoDB Atlas or a MongoDB Replica Set so multi-document transactions execute atomically.
- Serve behind a reverse proxy (Nginx / Caddy) with HTTPS enabled so `secure` cookies are transmitted over TLS.
