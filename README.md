# The Century Academy LMS

Learning Management System for **The Century Academy of Science, Commerce & Arts**.

## Stack
- **Framework:** TanStack Start + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 (Century Academy Navy & Gold palette)
- **Database:** MySQL / MariaDB (`mysql2/promise`) — Hostinger ready
- **Deployment:** Nitro `node-server` + `app.cjs` (`lsnode` compatible)

## Roles
- **Admin / Principal** — Manage classes, subjects, users, parent links, fee vouchers, notices, and all academic records.
- **Teacher / Faculty** — Add lectures & notes, create/grade assignments, create timed MCQ quizzes, schedule live classes, mark attendance, upload exam marks, and resolve doubts.
- **Student** — Watch lectures, open notes, track progress, submit assignments, attempt timed MCQ quizzes, join live classes, check attendance/marks/fees, and ask doubts.
- **Parent (Read-Only)** — View linked child's subjects, assignments, quizzes, live classes, attendance, marks, fee status, and announcements.

## Quick Setup
1. Copy `.env.example` to `.env` and fill in your MySQL credentials (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) and a strong `JWT_SECRET`.
2. Initialize the database schema:
   ```bash
   npm run db:init
   ```
3. (Optional) Seed sample Science, Commerce & Arts data and demo accounts:
   ```bash
   npm run db:seed
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:8090`.

## Demo Accounts (after `npm run db:seed`)
| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@thecenturyacademy.com` | `Academy123!` (or `ADMIN_PASSWORD` from `.env`) |
| Teacher | `ayesha@thecenturyacademy.com` | `Teacher123!` |
| Student | `student@thecenturyacademy.com` | `Student123!` |
| Parent | `parent@thecenturyacademy.com` | `Parent123!` |

## Production Build (Hostinger)
```bash
npm run build
npm run start
```
The build creates `.output/` including `.output/app.cjs` for Hostinger Node.js hosting.
