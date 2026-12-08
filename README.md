# Vidya — school management (admin, Release 1)

Monorepo: one place for the API, the two web apps and the shared database code.

```
apps/api        NestJS 11 API on http://localhost:4000/api      (staff + parent app use it)
apps/web        Next.js 15 Vidya app for staff and parents on http://localhost:3000
apps/site       Next.js 15 public school website on http://localhost:3001 (no login; reads the database itself)
packages/db     Prisma schema, migrations, demo data, money helpers, website rules (site.ts, site-server.ts)
packages/tokens Design-system colours and type (tokens.css)
```

The website and the Vidya app are separate apps: a change or a deploy of one never touches the other. Both use the same database, so an enquiry on the website shows up in Vidya → Admissions, and Settings → School website changes the website.

## Run it on your computer (first time)

You need:
- **Node.js 22** or newer: https://nodejs.org (LTS)
- **pnpm**: after Node is installed, run `npm install -g pnpm`
- **A Neon database** (free): https://neon.tech

### 1. Make a Neon database

1. Sign up at neon.tech → **New project** → name it `vidya`, region **Asia Pacific (Singapore)** (closest to India).
2. Open the project → **Connect**.
3. Copy the connection string **with "Pooled connection" ON** (host has `-pooler`). This is `DATABASE_URL`.
4. Turn "Pooled connection" OFF and copy again. This is `DIRECT_URL`.

### 2. Set up the project

Open a terminal in this folder (`vidya`).

```bash
pnpm install
```

Copy `.env.example` to a new file named `.env` (same folder). On Windows PowerShell:

```bash
copy .env.example .env
```

Open `.env` and paste:
- the two Neon strings into `DATABASE_URL` and `DIRECT_URL`,
- a random secret into `JWT_SECRET`. Make one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Create the tables and demo data

`pnpm install` also makes the Prisma client (`pnpm db:generate`). If a command ever says *"@prisma/client did not initialize yet"*, run:

```bash
pnpm db:generate
```

```bash
pnpm db:deploy
```

```bash
pnpm db:seed
```

### 4. Start

```bash
pnpm dev
```

`pnpm dev` starts all three. Open http://localhost:3000 to log in to Vidya, and http://localhost:3001 to see the school website.

Logins:

| Who | Phone | Password |
|---|---|---|
| Owner (Rajesh Agarwal) | 9999999999 | vidya@123 |
| Office / Admin (Sunita Rao) | 9888888888 | vidya@123 |
| Accountant (Vikas Jain) | 9777777777 | vidya@123 |
| Teacher (Priya Verma) | 9666666666 | vidya@123 |

Demo data only. Change these passwords before real use.

## Every day after that

```bash
pnpm dev
```

## Got new code (a new zip)?

Copy your `.env` into the new folder, then:

```bash
pnpm install
```

```bash
pnpm db:deploy
```

`db:deploy` adds the new tables and columns (days 5–7 add `fees`, `fine_once`, `fee_head_flags`; days 8–9 add `admissions`; attendance adds `attendance`) and keeps your data. Fee heads named "Tuition…" are marked as tuition and "Transport…" / "Bus…" / "Van…" as bus-only. Run `pnpm db:seed` only on an empty database.

A school made before days 5–7 starts with late fine ₹0 and sibling discount 0%. Set them in **Fees → Fee structure**. Want the full demo with sample fees instead? Make a new Neon branch, put its strings in `.env`, then run `pnpm db:deploy` and `pnpm db:seed`.

## Useful commands

| Command | What it does |
|---|---|
| `pnpm dev` | Start API + web, reload on save |
| `pnpm build` | Production build of everything |
| `pnpm typecheck` | Check types in all packages |
| `pnpm --filter @vidya/api test` | Run API tests |
| `pnpm db:migrate` | After you change `schema.prisma`: makes a new migration and applies it |
| `pnpm db:deploy` | Apply existing migrations (fresh database, or after pulling new code) |
| `pnpm db:seed` | Add the demo school (skips if it is already there) |
| `pnpm db:studio` | Open Prisma Studio to see the tables in a browser |
| `pnpm school:create "School name" "Owner name" 9876543210 "password"` | Add a real school with no demo data; the owner logs in and sees the setup wizard. See `FIRST-DAY.md` |
| `pnpm --filter @vidya/db run reset-password 9999999999 "new-pass-123"` | Owner forgot the password |

## What works now (days 1–10 + attendance + Release 1)

**Days 1–2**
- Log in with phone + password, 12-hour session, logout. 5 wrong passwords → that phone is locked for 15 minutes.
- Roles: Owner, Office/Admin, Accountant, Teacher. The API checks the role on every call; the owner can do everything.
- Staff & roles: add staff, reset their password, turn their login off/on. Turned-off staff are logged out at once.
- School details, academic sessions (closed = read-only), audit log, dashboard counts.

**Days 3–4**
- **Setup wizard** (`/setup`): school name/city/board → session dates and sections per class (− / +) → main fees by class band → team → done. Each step saves when you press Next. Sections that already have students are never deleted.
- **Excel import** (`/students/import`): choose an .xlsx or .csv → Vidya guesses which column is what (e.g. "Father Mobile" → parent phone), you can change it → check (nothing saved yet) → import.
  - Understands classes like `8B`, `VIII-B`, `Class 8 - B`, `Std. VIII(B)`, `U.K.G. A`, or class and section in two columns. A class with one section needs no section letter.
  - Dates are read day-first (`05/07/2014` = 5 July), plus Excel date cells and `5 Jul 2014`.
  - Rows with a problem (missing date of birth, unknown class, bad phone, duplicate admission no., already in Vidya) are kept aside. Download them as a CSV with a "Problem" column, fix in Excel, import that file.
  - Good rows are saved all together or not at all. Missing admission numbers get the next free number.
  - **Undo**: an import can be undone for 7 days, as long as no fee was billed for those students.
  - 2,000 rows: check takes well under a second, import about a second.
- **Students** (`/students`): counts, filters (Active / RTE / Left school), class filter, search by name, admission no., parent name or phone, 50 per page.
- **Add student** (`/students/new`) and **student profile** (`/students/:id`): details with edit, history (one row per school year, closed years read-only), family (same parent phone). Every edit and every profile view is in the audit log.

**Days 5–7: fees**
- **Fee structure** (`/fees/structure`): one table, fees × classes, typed in rupees. "Same for all" copies the first class's amount across. Add a fee (every month / every 3 months / once a year / at admission, bus-only or not), remove one. Due day, late fine per week, most fine per bill, sibling discount %. Owner and office can change it; the accountant can only see it. Changes apply to **new bills only**; bills already made never change.
- **Monthly bills**: "Make bills up to <this month>" on `/fees` makes one bill per student per month, from the start of the session. Pressing it again is safe: it only adds bills that are missing (for example, a student added later). The counter also makes any missing bills for that student by itself.
  - Monthly fees every month, quarterly fees in Apr / Jul / Oct / Jan, yearly fees in April (or the first month of a student who joins late), admission fee only for students admitted through Vidya this session (not imported ones).
  - Bus fee only for students marked "takes the school bus".
  - RTE students: everything except bus fee is waived (shown as a minus line on the bill).
  - Sibling discount: % off tuition for a child whose brother/sister studies here (same parent phone).
- **Late fine**: per started week after the due date, up to the limit per bill. It is worked out live and charged once: when money is taken, each bill's fine becomes its own "Late fine · <month>" bill, so it is never charged twice. The owner or office can waive it at the counter (audit log records who).
- **Fee counter** (`/fees/collect`): search by name, adm. no. or parent phone → all unpaid bills with lines, due date, late fine, total in words → Cash / UPI / Cheque / Card / Bank transfer → amount (part payment is fine; oldest bills are paid first) → receipt. A double click or a retry after a dropped connection never makes two receipts. Two counters taking money for the same student at once are handled safely.
- **Receipt** (`/fees/receipts/:id`): numbered `R/2026-27/000001` with no gaps, school name, student, what was paid for, amount in words, still due. "Print / Save as PDF" uses the browser's print dialog; it opens on its own when you come from the counter.
- **Cancel a receipt**: owner only, with a reason. The bills become due again, the receipt stays on record marked CANCELLED, and the day book stops counting it.
- **Fees desk** (`/fees`): collected today, overdue amount and students, this month's % paid. "Who owes" list (class filter, overdue only, search, biggest first, "Collect →" on each row, download as Excel/CSV). "Day book": every receipt of a day with totals by mode.
- Student profile has a **Collect fees** button, and its history shows billed / paid / due per year.

Different from the design for now: fee changes do not need owner approval; amount in words is English only; no WhatsApp receipt; no advance payment (you cannot take more than the dues); cancelling a receipt is owner-only instead of a second-person approval.

**Days 8–9: dashboard and admissions**
- **Dashboard** (`/home`): fees collected today, overdue fees, students (joined this month), admissions in progress. A bar chart of fees collected in the last 7 days (hover or tab to a bar for the amount). "Needs your attention": overdue students, this month's bills not made, enquiries not called in 2 days, visits booked today, students without a date of birth, unfinished setup. "All clear for today" when there is nothing. Recent activity from the audit log (owner and office only). Teachers see a simple page.
- **Admissions board** (`/admissions`): Enquiry → Visit booked → Form filled → Admitted, plus "Not joining". Each card shows the class, parent, phone, last step, visit date, documents pending. A red chip and a banner for enquiries nobody has called in 2 days. Search, class filter, and a "By class" table (students now, in progress, admitted this session).
- **New admission** (`/admissions/new`): child, class, date of birth (with an age check for the class), seat type (paid / RTE), bus, parent phone, father/mother name, address, how they heard of us, notes, documents (Aadhaar optional).
  - If the parent phone is already with us, it shows the brothers/sisters and can copy the parent details; the sibling discount is added.
  - Warns (and the server refuses) if the same child with the same phone is already a student.
  - "First payment" shows the real first bill (same rules as fee bills) before admitting.
  - **Admit**: pick the section (the emptiest one is chosen for you), admission no. optional → the child becomes a student in that class, this month's bill (with the admission fee) is made, and "Collect first payment" opens the fee counter.
  - Or save as enquiry / visit booked / form filled and admit later from the admission's page.
- **Admission page** (`/admissions/:id`): move it on (called the family, visit booked with date, form filled, not joining with a reason, open again), edit details, admit, and a "What happened" history.
- Owner and office can change admissions; the accountant can only see them; teachers do not see them.

Different from the design for now: no seat limits per class; no WhatsApp to the parent after admission; no document upload (only "received" ticks); admissions are for the current session (next-session admissions come with "start new session").

**Day 10: testing pass**
- **Phone layout**: on a phone the sidebar becomes a **Menu** button at the top left (closes on Esc or when you pick a page). Home shows the 4 numbers as 2 × 2 cards. Wide tables (fee counter, who owes) scroll sideways inside their card, never the whole page. Checked on every page at Pixel 7 size.
- **Friendly pages**: a wrong or old link (student, receipt, admission) shows "We could not find that" with a way back. If a page fails to load, it shows "This page did not open" with **Try again**; if the API itself is stopped, "Vidya did not open" tells you to start it.
- **Screen readers**: every form label now points at its field, and hints and errors are read out with the field.
- Full run again on a fresh database: setup wizard, Excel import + undo, add/edit student, fee structure, bills, counter, receipt, cancel, admissions, admit, dashboard, all four roles. 14 API tests pass.
- **Going online**: see `DEPLOY.md` (AWS Lightsail in Mumbai: one server + managed PostgreSQL, about ₹33,000 a year; setup script for HTTPS and auto-restart). Starting a real school with no demo data: `FIRST-DAY.md`.

**Attendance**
- **Class teachers** (`/attendance/teachers`): owner or office picks the class teacher of each class. Changes save at once. A teacher can have more than one class.
- **Take attendance** (`/attendance/:class`): everyone starts as Present; tap **A** for absent, **Late** (counts as present) or **Leave** (absent, parent informed). Live Present / Absent count. "Check & submit" shows the absent names once more before saving. A student absent on the class's last day is marked "absent on <day>" as a hint.
  - The class teacher can take and change **today** only. The owner and office can take or change any earlier day of the session (for example, when the teacher was on leave).
  - If two people save the same class on the same day, the later one is asked "Save yours instead?", so nobody overwrites the other by accident.
  - Sundays and holidays are closed: no attendance on them. Students who joined later or left earlier are not on that day's list.
  - Every take and every change is in the audit log ("changed attendance for 4B on 3 Dec: Kabir Khan Absent → Absent – informed").
- **Attendance desk** (`/attendance`, owner and office):
  - **Day**: % present, classes still to mark (with the class teacher's name), every class with present/absent counts and who took it, any earlier date.
  - **Absent 3 days or more**: students away 3 school days in a row, "! Call parent" or "✓ Leave note", with the parent's phone.
  - **Month**: average %, by class group (Nursery–UKG, 1–5, 6–8, 9–10, 11–12), every class, and students **below 75%** this session.
- **Holidays** (`/attendance/holidays`): add or remove holidays for the session. A day that already has attendance cannot become a holiday.
- **Home**: owner/office see "Today’s attendance" (before 10 AM: "in progress"). After 10 AM, classes not marked and students absent 3+ days with no note show under "Needs your attention". Teachers see "Attendance · 4B — Not taken" with a **Take attendance** button.
- **Student profile**: attendance % this session, days present / absent / late, recent absences, and "! Below 75%".
- Accountants do not see attendance (as in the design).

Different from the design for now: no offline mode (needs internet); no WhatsApp to parents of absent students; no period-wise attendance; teachers cannot edit after the day (the office can); the list is by roll number once roll numbers are set (Students → Roll numbers), by name until then.

**Release 1-a: leaving school, TC, roll numbers, reports**
- **Leaves school / TC** (student profile → "Leaves school / TC", owner and office): last day, reason, conduct, and "Issue TC now". The student moves to **Left school**, keeps all history, and is no longer billed. The fee counter can still take old dues from them.
  - **TC lock**: a TC cannot be issued while fees are pending ("TC locked — ₹X fees pending" with a link to the counter). Only the **owner** can issue it anyway, with a written reason; the dues stay on the "Who owes" list and the reason goes to the audit log.
  - TC numbers run without gaps per school: `TC/2026-27/0001`. The TC page (`/students/:id/tc`) is a printable A4 certificate: 15 rows incl. date of birth in words, first and last class, attendance, dues, signature lines. Print / Save as PDF opens on its own after issuing.
  - A left student without a TC can be marked "Studying here again". After a TC is issued this is blocked (make a new admission instead).
- **Roll numbers** (Students → **Roll numbers**, owner and office): pick a class, type numbers or press "Number A–Z by name" / "Number by admission no.", Save. The same number twice is shown in red and cannot be saved. A number of a student who left cannot be reused. Moving a student to another class clears their roll number. Attendance and the register list students by roll number.
- **Reports** (`/reports`): each opens as a table, prints, and has **Download (Excel)** (a CSV that opens in Excel with ₹ and Hindi names intact).
  - Class strength (boys, girls, RTE, bus, new this session, total row) · Student register (all details, by class) · Fee collection (from–to dates, total, by mode, by day, every receipt, cancelled ones shown but not counted) · Attendance register (one class, one month, P / A / L / Lv / H grid like the paper register, "not taken on N school days") · Missing details (DOB, gender, parent, phone, address — for UDISE+ and the TC) · Left school & TCs · Admissions (by source and by class, joined %).
  - The accountant sees only Fee collection. Teachers do not see Reports.
- Class lists and counts now count only students studying now (not those who left).

**Release 1-b: Hindi screens**
- Every screen works in **Hindi or English**. Switch with the **हिंदी / English** button at the top right (also on the login page). Each staff login remembers its own choice: log in in Hindi and Vidya stays in Hindi for you, while the owner can stay in English.
- Printed papers follow the screen language: the **fee receipt** (amount in words: "दो हज़ार पाँच सौ रुपये"), the **TC** (all 15 rows, date of birth in words: "दस जनवरी दो हज़ार सत्रह"), reports and their Excel downloads.
- Error messages from the server (wrong password, TC locked, closed session…) also show in Hindi.
- Stays as typed: names of people and the school, fee names and holiday names the school typed, and the audit log entries (they are a record). TC, RTE, UPI, UDISE+, Excel stay as these words. Numbers stay 0–9.
- Adding Hindi for new text: write `t('English text')` in the screen and add the Hindi in `apps/web/src/lib/i18n/hi/<area>.ts`. `pnpm --filter @vidya/web i18n:check` lists any text without Hindi.

**Release 1-c: parent app**
- Parents open **`/parent/login`** on their phone (link also on the staff login page) and log in with the phone number the school has for them.
- The office makes the login: open a student → **Parent app login** → **Make parent login**, or **Students → Parent logins** for a whole class. Print the slip (phone + 8-digit password) and send it home. The password shows only once; **Give a new password** if it is lost. **Turn off** stops the login at once.
- First login asks the parent to set their own password. Then they see each child: today's attendance, the month day by day, fees due (with late fine), and every receipt (print / save as PDF). Hindi or English with the same button.
- Brothers and sisters with the same parent phone share one login. A parent can never open another family's child or receipt, or any staff page.
- Upgrade an existing database with `pnpm db:deploy` (adds the `parent_accounts` table).

**Release 1-d: attendance without internet**
- A teacher who opened Vidya once with internet can take attendance in class with **no internet**: open Vidya, the class opens from the list kept on the phone, mark and submit. It shows **"Saved on this phone"**.
- When the internet is back, Vidya sends it by itself (a green line says so). A thin line at the top shows "No internet" or "1 attendance waiting to send"; **See →** opens *Attendance without internet*.
- If the office saved the same class meanwhile, the teacher chooses: **Send mine anyway** or **Keep theirs, delete mine**.
- Sent late (next day, up to 2 days)? Accepted if nobody saved that class/day yet; the audit log says "taken without internet at …".
- Works only in the built app, not in `pnpm dev`: run `pnpm build`, then `pnpm --filter @vidya/api start` and `pnpm --filter @vidya/web start` in two PowerShell windows. To try it in Chrome: open Vidya once, then DevTools (F12) → Network → **Offline**, and open Attendance.
- The phone needs Vidya on **https://** (or `localhost`): browsers allow offline mode only there. Online deployment (`DEPLOY.md`) gives https. Log out asks first if something is not sent.

**Release 1 complete: year end, teachers, backup, going online**
- **Next school year** (owner and office; Dashboard reminds 45 days before the year ends, also under School details): 1) make next year's session (copies classes, class teachers and fee amounts), 2) decide each class: everyone moves up by default, change who stays or is not coming back, the last class passes out, 3) **Start** on the first day of the new session or later (steps 1–2 can be done any time before; until Start, attendance and bills stay in the old year). The old year is closed (read-only). Its unpaid fees stay with each student, labelled with the old year's name (e.g. "Dec 2026 · 2026-27"), count in **Who owes** and the Overdue total, and are collected at the counter as usual. A month already billed is never billed again in the new year.
- **My class** (teachers): only their own class: students, parent phone (tap to call), attendance % this session, and fees as **Fees clear / Fees due / Fees overdue**, never amounts. A student page shows the month day by day.
- **My password** (everyone, in the menu): change your own password.
- **Backup** (owner only, under Settings): Excel-ready files for students, fee bills, receipts, attendance, staff (no passwords) and admissions, plus one full backup file (for a developer to restore from; there is no restore button yet). Every download goes to the audit log.
- **Who owes** on phones shows cards instead of a wide table.
- **Going online**: `DEPLOY.md` and `deploy/setup-server.sh` (AWS Lightsail in Mumbai, HTTPS, restarts by itself). **Real school without demo data**: `pnpm school:create …` and the checklist in `FIRST-DAY.md`.
- No database change in this part; `pnpm db:deploy` has nothing new to add.

**School website (public, no login)**
- A separate app (`apps/site`, http://localhost:3001 on your computer; on Vercel see [DEPLOY-WEBSITE.md](DEPLOY-WEBSITE.md)) shows the school's own website: **Home**, **About**, **Admissions** (`/apply`: steps, documents, fee table if turned on, enquiry form), **Notices**, **Gallery** (tap a photo to see it big), **Contact** (call, WhatsApp, map) and **Verify a TC** (another school checks a TC number + first name; only a short name like "Kabir K." is shown).
- Phones get a Call / WhatsApp / Enquire bar at the bottom. English and Hindi.
- An enquiry from the website lands in **Admissions** with source **Website**. Same phone + class within a day is not added twice; bots and too many tries are blocked.
- **Settings → School website** (owner and office): colour (6 themes), logo, photos, every text, numbers strip, why-us points, principal's message, facilities, achievements, admissions on/off and steps, notices, gallery (photos are made smaller in the browser before upload) and contact. Saving shows the change on the website at once.
- Until the first save the website shows **sample text** (and a yellow warning in the editor). Read and change every line before telling parents.
- Photos are stored in the database, so the normal database backup covers them.
- Staff log in from **Staff login** at the bottom of the website (goes to the Vidya app: set `STAFF_URL` for the website). The parent app login is **not** on the website yet (comes later).
- Database change: run `pnpm db:deploy` (adds `schools.website` and the `site_images` table).

## Rules the code follows

These come from the handoff doc (Backend architecture). Please keep them.

1. **Every table has `school_id`, every query filters by it.** Take it from the logged-in user (`@CurrentUser()`), never from the request body.
2. **Money is integer paise.** ₹1,250 is `125000`. Use `rupeesToPaise()` and `formatPaise()` from `@vidya/db`.
3. **Payments are append-only.** Fix a mistake by voiding and adding a new payment, never by editing.
4. **Each change writes an audit row in the same transaction** (`audit.log(entry, tx)`).
5. **One Enrollment row per student per session.** A closed session is read-only.
6. **Design tokens only.** Use the Tailwind names (`bg-brand`, `text-muted`, `bg-danger-soft`…) that map to `tokens.css`. No raw hex in components. Tap targets 48px (`min-h-12`), text 13px or larger.

## How a request flows

Browser → `localhost:3000/api/...` → Next.js forwards to the API (`next.config.ts` rewrite) → `AuthGuard` checks the login cookie and loads the user → `RolesGuard` checks `@Roles(...)` → the controller validates input with Zod → the service reads/writes with Prisma and writes the audit row.

Because the browser only talks to `localhost:3000`, the login cookie works without CORS setup.

## Problems?

### On Windows (PowerShell)

- Keep the folder somewhere simple like `C:\code\vidya`, **not** inside OneDrive or Desktop sync. OneDrive locks `node_modules` and `pnpm install` fails with `EPERM`.
- **`running scripts is disabled on this system`** when you type `pnpm`: run this once, then answer `Y`:

  ```bash
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```

- Make the `.env` file:

  ```bash
  Copy-Item .env.example .env
  ```

  ```bash
  notepad .env
  ```

  Check that Notepad did not save it as `.env.txt`.
- **`EPERM: operation not permitted`** during `pnpm install`: stop `pnpm dev` first (`Ctrl + C`), then run `pnpm install` again.
- **`EPERM … rename … query_engine-windows.dll.node`** during `pnpm db:generate`: `pnpm dev` is still running and holds that file. Stop it (`Ctrl + C` in that window), run `pnpm db:generate` again, then `pnpm dev`. If the client was already made once, you can skip this and go on with `pnpm db:seed`.
- **`@prisma/client did not initialize yet`** when you run the seed or `pnpm dev`: run `pnpm db:generate` once (with `pnpm dev` stopped).
- **Login says "Phone number or password is wrong"** on a new database: the demo data is not there yet. Run `pnpm db:deploy`, then `pnpm db:seed`, and log in again.
- **No `.env` file** (the API says `JWT_SECRET is missing`, or the database cannot be reached): `.env` is never inside the ZIP. Copy it from your old folder, or make it again from `.env.example` (step 2).
- **Port 3000, 3001 or 4000 already in use**: find the process number (last column) with the first command, then stop it with the second (put your number in place of `1234`):

  ```bash
  netstat -ano | findstr :3000
  ```

  ```bash
  taskkill /PID 1234 /F
  ```


- **`P1001: Can't reach database server`**: check `DATABASE_URL` in `.env`, and that it ends with `?sslmode=require`. Neon free projects sleep when idle; the first request can take a few seconds.
- **`JWT_SECRET is missing or too short`**: set `JWT_SECRET` in `.env` (at least 16 characters).
- **Port 3000 or 4000 already in use**: close the other app, or change `PORT` in `.env` (API) and the `-p 3000` in `apps/web/package.json`.
- **Login page keeps coming back**: clear cookies for localhost, then log in again.
