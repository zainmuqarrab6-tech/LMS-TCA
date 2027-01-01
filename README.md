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
- **Parent (Read-Only)** — See linked child's subjects, assignments, quizzes, live classes, attendance, marks, fee status, and announcements.

## Setup
1. Copy `.env.example` to `.env` and fill in the MySQL details, a long random `JWT_SECRET`, and `ADMIN_EMAIL` / `ADMIN_PASSWORD` for the first admin.
2. `npm install`, then `npm run dev` and open `http://localhost:8090`.

The LMS creates and updates its tables by itself when it starts, and makes the first admin account if there is none. The admin then adds classes, accounts and subjects under **Admin Setup**.

If the admin password is lost: set a new `ADMIN_PASSWORD` and `ADMIN_PASSWORD_RESET_ON_BOOT=true`, restart, sign in, and remove that line again.

`npm run db:seed` adds demo data to a test database. It refuses to run with `NODE_ENV=production`.

## Rules in the code
- Attendance, exam results and monthly fees are kept in the Academy portal only. `src/lib/features.ts` turns these pages on for a customer without that portal.
- Every server function checks who asks: `src/lib/server/access.ts` decides which classes a person may open. A class with a paid batch opens only after the payment is approved.
- The LMS is for courses (Computer and Arts first), not for school classes.
- Way of a student: the website form leads to `/apply`, where they choose a batch, e-mail and password. A free batch is approved at once, a paid one after the office has checked the fee. The admin can also add students under **Students**.
- A course has weeks (`course_weeks`): a module title, topics, lectures, assignments and quizzes. Week 1 opens at the start date and time of the batch, then one more week every 7 days. Before that students see names only, no links.
- The assignment of a week closes when that week of the batch ends. Things without a week are open from the start.
- Live classes: "LMS video room" (needs `LIVE_KEY_ID` and `LIVE_PRIVATE_KEY`, see `.env.example`) and "YouTube Live" run inside the LMS; Zoom and Google Meet open in their own app. Students can join from 15 minutes before the start.
- Dates are stored and shown in Pakistan time.
- Nobody is marked present automatically.
- A fee voucher is never overwritten. Its status follows from the money received.
- Monthly batches (`fee_period = 'monthly'`): the enrollment payment is month 1. The LMS makes the voucher of month 2, 3, … itself, 7 days before it is due (due = batch start + 1, 2, … months; none after the batch end date). It runs at start, every hour, and when a student opens the dashboard or Fee Status. A voucher the admin already made by hand for that student and month is taken over, not billed twice.
- The student (or parent) pays by JazzCash, EasyPaisa or bank and sends the transaction ID and receipt from **Fee Status**. The admin checks it on **Fee Status** ("Check payment"): accept marks the month paid, return needs a reason and the student can send again. One transaction ID pays one fee.
- When a monthly voucher is more than 7 days late and no payment is waiting for the office, the weeks of that course that open on or after its due date close until it is paid. Earlier weeks stay open. The numbers are in `src/lib/fee-schedule.ts`.
- A quiz runs on the clock of the server and can be taken once, unless the teacher allows it again.
- The video player hides the YouTube controls, but a skilled person can still find the video address. YouTube cannot fully protect a video.

## Checks
```bash
npm run typecheck
npm test
```
`tests/api.test.mjs` needs an empty local MariaDB: set `TEST_DB_PORT`. Without it these tests are skipped. It only ever uses the database `lms_test` on this computer.

## Production build & Hostinger Deploy (Node 22)
```bash
npm run build
npm run start
```
The build creates `.output/` including `.output/app.cjs` for Hostinger Node.js hosting:
1. Select **Node.js 22** in Hostinger hPanel.
2. Place your production `.env` file **beside** `.output/` (one level above `.output/app.cjs`, i.e., `../.env` relative to `app.cjs`).
3. Set `PUBLIC_APP_URL=https://lms.thecenturyacademy.com` and `PUBLIC_WEBSITE_URL=https://thecenturyacademy.com`.
4. Point a 5-minute uptime check (e.g. UptimeRobot) at `GET https://lms.thecenturyacademy.com/api/public/health`.

### Daily MySQL Backups & Retention
Put DB credentials in `~/.my.cnf` (`chmod 600 ~/.my.cnf`) and schedule a daily Hostinger cron:
```bash
0 2 * * * mysqldump --defaults-extra-file=$HOME/.my.cnf --single-transaction --quick DBNAME | gzip > $HOME/backups/lms-$(date +\%F).sql.gz && find $HOME/backups -name 'lms-*.sql.gz' -mtime +14 -delete
```
Download an off-site copy weekly and test restoring into a scratch database before each batch launch.

To prune payment proof files older than 12 months after approval:
```bash
npm run db:prune-proofs -- --dry-run
npm run db:prune-proofs
```

To explicitly re-seed Basic Computer Course weeks/lessons from `database/seeds/basic-computer.json`:
```bash
npm run db:seed:curriculum
```
