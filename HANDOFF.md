# Handoff for the next Claude session

Read this first, then `README.md`. It holds everything an earlier session knew. You do not need the old chat.

## Who and what

- The user is building **Vidya**, school-management software for Indian private schools (K-12).
- Reply to the user in **Hinglish** (Roman Hindi mixed with English), short and plain.
- **Design:**
  - 74 screens: https://claude.ai/artifact/XmTjSQdq2KRUrWGC4ZnsRM
  - Handoff / spec doc: https://claude.ai/artifact/AFq5W4aFQHmjL49D9Lwmnw (Claude Doc id `4af44a22-fdb0-403e-a6f7-d733c7aace38`).
  - Read the relevant screen or section before building a feature.
- **Current goal:** a 2-week **admin MVP**, running only on the user's own computer for now.

## User's rules (do not break)

1. **No git push and no PR** until the user says so. Commit locally only.
2. At the end of each phase, deliver a ZIP:
   - Make it with `git archive --format=zip --prefix=vidya/ -o /home/user/vidya-<phase>.zip HEAD`.
   - Send it with SendUserFile, plus 2–3 screenshots.
3. **The user runs it locally on their own machine. No Docker.** The database is **Neon Postgres**: `DATABASE_URL` is the pooled URL and `DIRECT_URL` is the direct URL, both in the root `.env`.
4. README steps must work on the user's machine. Each new migration must also upgrade an existing database safely (`pnpm db:deploy`), not only a fresh one.
5. Password login only for now (no OTP). Not in this MVP: Razorpay, WhatsApp, parent app.

## 2-week plan and status

| Days | Scope | Status |
|---|---|---|
| 1–2 | Monorepo, DB, auth, roles, staff, audit, school details | ✅ commit 3d0ba2c, `vidya-day1-2.zip` |
| 3–4 | Setup wizard, Excel import + undo, students list / add / profile | ✅ commit a9e49d9, `vidya-day3-4.zip` |
| 5–7 | Fee structure, bills, counter, receipt, dues, day book, cancel | ✅ commit ec19de0, `vidya-day5-7.zip` |
| 8–9 | Dashboard (`/home`, API `GET /dashboard`) + admissions board / new / detail / admit (API `/admissions`) | ✅ commit a3200fd, `vidya-day8-9.zip` |
| 10 | Testing pass, phone layout (mobile menu), `Field` a11y, error / not-found pages, `DEPLOY.md` | ✅ `vidya-day10.zip` |
| 11–12 | Attendance: class teachers, take/change by class, holidays, day + month report, absent 3+ days, below 75%, dashboard + teacher home, student profile | ✅ `vidya-attendance.zip` |
| R1-a | Leaving school + TC (lock on dues, owner override, gapless TC no.), roll numbers, Reports hub (7 reports + CSV) | ✅ `vidya-r1a.zip` |
| R1-b | Hindi UI: every screen, receipt + TC in Hindi, API errors in Hindi, per-user language | ✅ `vidya-r1b.zip` |
| R1-c | Basic parent app (`/parent`): office makes logins (one per parent phone, slips for a whole class), parent sets own password, sees children, today's mark, month attendance, dues, receipts; Hindi | ✅ `vidya-r1c.zip` |
| R1-d | Attendance without internet: class list kept on the phone, offline page from a service worker, outbox sent by itself, conflict choice, late send up to 2 days (audited) | ✅ `vidya-r1d.zip` |
| R1 done | Next school year (prepare / plan per class / start; old dues labelled with old session), teacher **My class** (fee status only, no amounts), **My password**, owner **Backup** (CSV + full JSON), Who-owes phone cards, Lightsail `DEPLOY.md` + `deploy/*.sh`, `pnpm school:create` + `FIRST-DAY.md`, README Windows notes | ✅ `vidya-r1-complete.zip` |
| Website | Public school website, now its own app `apps/site` (Vercel-ready, limited DB login) ( `/`, `/about`, `/apply`, `/notices`, `/gallery`, `/contact`, `/verify-tc`), enquiry → Admissions, TC check, **Settings → School website** editor with photos, Hindi | ✅ `vidya-website.zip`, split + Vercel: `vidya-site-vercel.zip` |
| next | **Ask the user.** Likely: feedback from their local run, then going online on Lightsail (scripts not yet run on real AWS). | ⏭ |

Sidebar items still marked "Soon": none.

After day 10, still open:
- Run the full flow on a real Neon branch (the user does this locally): `db:deploy` on an older database, `db:seed` on an empty one.
- Login lock is in memory: run one API instance, or move it to the DB before scaling.
- Wide tables scroll inside their card on phones (Who owes now has phone cards).

## School website: key design
- **Parent login is NOT linked on the website on purpose. The user wants to integrate it later** (`/parent/login` is in apps/web; add a link in `apps/site/src/app/_c/footer.tsx` and the header when asked).
- **Separate app `apps/site`** (port 3001) so the website never conflicts with the staff app (`apps/web`, port 3000). It reads Postgres directly with Prisma (no API), using the shared rules in `packages/db/src/site-server.ts` (`getPublicSite`, `getSiteImage`, `createEnquiry`, `verifyTc`, Zod `EnquirySchema` / `TcQuerySchema`, `SiteError`). The API's `/api/site/*` public endpoints call the same functions; the staff editor (`apps/web` Settings → School website → API `site/admin`) stays in the API.
- `apps/site` route handlers: `GET /api/site/img/:id` (immutable cache), `POST /api/site/enquiry`, `GET /api/site/tc`. Pages are `force-dynamic` (fresh content every view, no revalidation needed). Own i18n copy (`apps/site/src/lib/i18n`, dictionary `hi.ts`), own `pnpm --filter @vidya/site i18n:check`.
- Env: site `DATABASE_URL`, `STAFF_URL` (Staff login link), `SITE_SCHOOL_ID` (optional); staff app `SITE_URL` (Open the website button).
- **Vercel**: Root Directory `apps/site`; `apps/site/vercel.json` builds `@vidya/db` then the site; region `sin1`. `next.config.ts` sets `outputFileTracingRoot` + `outputFileTracingIncludes` for the pnpm Prisma engine (without it the deployed site cannot find the query engine; checked with `SITE_STANDALONE=1 next build` and running only the traced files). Guide: `DEPLOY-WEBSITE.md`.
- **Limited DB login** `vidya_site` (`deploy/website-db-role.sql`): SELECT on website tables, column-level SELECT on users/students/enrollments/admissions, INSERT on admissions/audit_logs. So site-server queries must `select` only granted columns. Tested: flowsite passes as `vidya_site`; payments/password_hash/delete are denied.
- Content: `School.website` (JSON, `SiteContent` in `packages/db/src/site.ts`; merged over `defaultSite()`). Photos: `site_images` (bytea, max 1.5 MB, magic bytes checked, 200 per school). Which school: `SITE_SCHOOL_ID` or the oldest school.
- Enquiry: honeypot `website`, 5/hour per IP (in memory, best effort), 3/day per phone (counted in DB), dedupe phone+grade within a day, needs an open current session, `createdById` = first owner, audit `admission.website` (actor null).
- Shared constants used by client and server components go in a plain module (`_c/nav.ts`): exporting them from a `'use client'` file breaks server imports.
- Test: `e2e/flowsite.js <shots> <db>` with apps/web on :3000 and apps/site on :3001 for the same DB (47 checks).

## Year end / My class / Backup (R1 complete): key design
- `apps/api/src/new-year`: next session = first OPEN, not-current session starting after the current one. Name from the current name (`nextSessionName`, "2026-27" → "2027-28"). `prepare` copies class sections (+ class teachers) and fee rules. A class counts as planned when an audit row `newyear.plan` exists with `entityId` = old class id. `start` needs every class with students planned and today ≥ startsOn − 31 days; closes the old session.
- Old bills keep their `sessionId`. Counter labels them `Mon YYYY · <old session>`; Who owes, the Overdue total and My class read bills of every session. `makeBills` skips a month already billed in any session.
- `apps/api/src/my-class` is `@Roles('TEACHER')` and only returns classes where the user is class teacher; fees are 'clear' | 'due' | 'overdue', never amounts.
- `apps/api/src/backup` is `@Roles('OWNER')` (`@Roles('OWNER')` means owner only). `GET /backup/:part.csv` (UTF-8 BOM, rupees) and `/backup/full.json` (Prisma `omit` drops password hashes). Each download is audited.
- Test flow: `e2e/flowr1e.js <out> <db>` on a fresh seeded DB (it shifts `ends_on` with psql so Start is allowed). Edge-case suites in `e2e/` (see `e2e/README.md`): `edge.js` 138, `edge-ny.js` 30, `edge2.js` 10 checks, all pass.
- Start is allowed only on/after the next session's `startsOn` (earlier would close the old year while March attendance/bills still belong to it). A class is "planned" only if its latest `newyear.plan` audit row (`after.students`) covers every active student now; saving a plan must list every active student. Start drops next-year enrollments of students who left meanwhile, and only one concurrent Start wins.
- Teachers can read roll numbers only of their own class.

## Stack

- **Monorepo:** pnpm 10 workspaces, Turborepo, TypeScript, Node 22.
- **`apps/api`:** NestJS 11, Zod 4 (validated by `ZodPipe`; errors come back as `{message, fields:[{field,message}]}`), JWT in the httpOnly cookie `vidya_token`, bcryptjs.
- **`apps/web`:** Next.js 15 App Router, React 19, Tailwind 4.
  - `/api/*` is rewritten to the API, so the browser stays same-origin.
  - Server components use `serverApi()`; client components use `api()`.
  - Building blocks: `components/ui.tsx`, `lib/money.ts`, `lib/links.tsx`.
- **`packages/db`:** Prisma 6 schema, migrations, seed, plus helpers:
  - `school.ts`: grades, parsing.
  - `money.ts`: `paiseInWords`, `monthKey`, and similar.
- **`packages/tokens`:** design tokens (CSS variables), mapped to Tailwind names in `apps/web/src/app/globals.css`.

## Code rules (also in README)

- Every table has `school_id`. Take it from `@CurrentUser()`, never from the request body.
- Money is integer **paise**.
- Payments are append-only. A cancel sets `voidedAt`; payments are never edited.
- Write the audit row in the same transaction: `audit.log(entry, tx)`.
- One Enrollment per student per session. Closed sessions are read-only (`assertOpen`).
- Roles: OWNER (always allowed), ADMIN, ACCOUNTANT, TEACHER, set with `@Roles(...)`.
- UI: tokens only, 48px tap targets (`min-h-12`), text 13px or larger, chips always carry a word, plain simple English in the UI.

## Admissions (days 8–9): key design

- `Admission` row per child: status ENQUIRY → VISIT → FORM → ADMITTED, or NOT_JOINING (needs a reason). `touchedAt` drives "not called in 2 days".
- Admit (`admitIn`): row lock (`FOR UPDATE`), the date of birth is required, the section must be of the class applied for, and the same name + parent phone as an active student is refused. Then `StudentsService.createIn(tx)`, then `FeesService.makeBills(tx, …, [studentId])`. The first bill is in the admission month, with the admission fee, because `admittedOn` falls in this session and the student was not imported.
- `POST /admissions` with `admit: {classSectionId}` creates and admits in one transaction; if the admit fails, nothing is saved.
- `GET /admissions/preview` runs the same `billLines()` as real bills (`FeesService.previewFirstBill`).

## Attendance without internet (R1-d): key design
- `apps/web/public/sw.js` (registered by `components/offline-sync.tsx`, only in the built app): `/_next/static/*` cache-first; staff page loads network-first, and if the network fails it shows the saved `/attendance/offline` page. `/api` is never cached. The app asks the SW to save the offline page (and its JS/CSS) while online (`postMessage('save-offline')`).
- `lib/offline/att-store.ts` (localStorage, per staff login, cleared on log out): `vidya.att.roster.<classId>` = class list last seen online (teachers: saved by itself every 15 min from `/attendance/day`; anyone: when they open a class today), `vidya.att.outbox` = attendance saved offline, one per class + day.
- Marker (`attendance/[id]/marker.tsx`): no internet, or the save fails with no answer / 5xx → goes in the outbox ("Saved on this phone"). `OfflineSync` sends the outbox on load, on `online`, and every 30 s; `ALREADY_SAVED` → conflict (teacher picks "send mine anyway" = `confirm` or "keep theirs"); other errors → "not accepted" with the server's reason.
- API `PUT /attendance/classes/:id` takes optional `takenAt`. A teacher may send a past day only if `takenAt` is on that day, it is at most 2 days ago, and nobody saved that class/day yet. Audit says "(taken without internet at …)". The office has no limit, as before.
- Log out with unsent attendance asks first. The roster may be old (a student joined): the server then refuses ("class list changed") and the teacher takes it again online.

## Parent app (R1-c): key design
- Own table `ParentAccount` (one row per school + phone), own cookie `vidya_parent` (30 days), own guard `ParentGuard` (`apps/api/src/parent`). Staff cookie never opens `/api/parent/*` and the parent cookie never opens staff APIs (401).
- Which children: ACTIVE students of that school whose `guardianPhone` = the login phone. Change a student's parent phone and access moves with it. Brothers and sisters share one login.
- Office (`@Roles('ADMIN')`, owner too): student page card "Parent app login" (make / new password / turn off-on), `/students/parent-logins?classId=` for a whole class with printable slips. Temp password = 8 random digits, shown once, `mustChange` = true; audit rows use a masked phone.
- `mustChange`: only `/parent/me`, `/parent/password`, `/parent/lang` work (others 403 `code: MUST_CHANGE`); web redirects to `/parent/password`.
- Web: `apps/web/src/app/parent/*` (phone-first), middleware sends `/parent/*` to `/parent/login`; `lib/parent-api.ts` for server components; receipt drawn by shared `components/receipt-view.tsx`. Hindi in `hi/parent.ts`.
- Not in R1-c: online payment, messages/notices, OTP (needs SMS), homework/results.

## Hindi (R1-b): key design

- English text in the code is the key: `t('Take attendance')`, `t('{n} students', { n })`. Missing Hindi falls back to English, so nothing breaks.
- `apps/web/src/lib/i18n/`: `core.ts` (makeT, translateApi, localizeMonths, `|context` keys like `'Open|verb'`), `server.ts` (`getT()`/`getLang()` from the `vidya_lang` cookie), `client.tsx` (`useT()`/`useLang()`, provider in the root layout), `hi/*.ts` one dictionary per area + GLOSSARY in `hi/index.ts`.
- Language lives on `User.lang` ("en"/"hi", migration `20261206090000_user_lang`). Login saves the login page's language; `PATCH /auth/lang` (header switch) saves it; both set the `vidya_lang` cookie (not httpOnly, 1 year, kept after logout).
- API messages stay English; `lib/api.ts` translates them in the browser (`hi/api.ts`: exact texts + regex patterns). Dashboard attention items are templates with `vars`.
- Amount/number words in Hindi: `numberInWordsHi`, `paiseInWordsHi` in `packages/db/src/money.ts`; API sends `totalInWordsHi`, `amountInWordsHi`, `duesInWordsHi`.
- Checker: `pnpm --filter @vidya/web i18n:check [path]` → MISSING = t() text without Hindi (must be 0); ENGLISH = text not wrapped (mostly false positives on code). Lists shown via `t(x.label)` get a `// i18n-keys` comment above them.
- `.overflow-x-auto { position: relative }` in globals.css stops sr-only captions from widening phone pages.

## Leaving / TC / reports (R1-a): key design

- `Student` has `leftOn/leftReason/conduct/tcNo/tcIssuedOn/tcIssuedById/tcDuesPaise/tcOverride`; `School.tcSeq` gives the gapless number via `UPDATE … SET tc_seq = tc_seq + 1 RETURNING` inside the tx. `@@unique([schoolId, tcNo])`.
- `apps/api/src/students/records.service.ts`: `leaving`, `leave`, `issueTc`, `rejoin`, `tc` (print data), `rolls`, `saveRolls`. Dues use the counter's rule (period ≤ this month or `fine-*`). Dues > 0: ADMIN 403, OWNER needs `override` ≥ 10 chars. Advisory lock per student.
- Reports: `apps/api/src/reports/` — read-only, ADMIN (+ OWNER), collection also ACCOUNTANT. Web `app/(admin)/reports/*`, `shared.tsx` keeps the role list (mirror of `@Roles`), `download-csv.tsx` makes the CSV client-side from the rows already loaded.
- `/school/classes` `students` count = ACTIVE students only.
- Test: `flowr1a.js` (fresh DB: leave+TC 0001, bills, lock for admin, owner override 0002, rolls dup + save, 7 reports, CSV, accountant).

## Attendance: key design

- `AttendanceDay` per class per date (`@@unique([classSectionId, date])`) holds the counts and who took / changed it; `AttendanceMark` per student per day (status PRESENT / ABSENT / LATE / LEAVE). LEAVE = "Absent – informed", counts as absent; LATE counts as present.
- Pure rules in `apps/api/src/attendance/rules.ts` (tested): `%`, Sunday/holiday closed, absent streaks (a day the class took no attendance does not break a run), class groups.
- Save (`PUT /attendance/classes/:id`): advisory lock on class+date, the sent list must equal the roster of that day, optimistic `version` (= `updatedAt`). A stale version gets 409 with `code: 'ALREADY_SAVED'`; the screen asks and resends with `confirm: true`.
- Who: OWNER/ADMIN any class, any day of the session up to today. TEACHER only classes where `classTeacherId` = them, and only today. ACCOUNTANT none.
- Roster of a day: enrollment in the class, `admittedOn` ≤ day, and ACTIVE or `leftOn` > day.
- Import undo is refused once attendance exists for those students; the setup wizard will not delete a section with attendance.
- Seed: 8 school days of history (Kabir Khan absent 3 days, Arjun Yadav on leave 3 days), 5 holidays. Today is left unmarked.

## Fees (days 5–7): key design

- **Bills:** one Invoice per student per month (`period` = "YYYY-MM"). Concessions are negative lines.
- **Making bills:** `makeBills()` is idempotent. The counter calls it for one student automatically.
- **Late fine:**
  - Computed live per bill, minus `fineSettledPaise`.
  - When money is taken, each fine becomes its own invoice, `fine-<receiptNo>-<YYYY-MM>`, with `fineOfId` pointing at its bill. A waived fine is stored with status WAIVED.
  - Cancelling a receipt reverses this.
- **Collect:**
  - Idempotency key unique per school.
  - `pg_advisory_xact_lock(hashtext(studentId))` stops two counters collecting for the same student at once.
  - Receipt numbers come from `UPDATE receipt_series ... RETURNING`.
  - Oldest bills are paid first.
- **India time:** use `indiaToday()` / `indiaDayRange()` in `apps/api/src/fees/billing.ts`.
- **Known differences from the design:**
  - No owner approval for fee changes.
  - Amount in words is English only.
  - No WhatsApp receipt.
  - No advance payments.
  - Cancel is owner-only (no second-person approval).

## Demo logins (seed, password `vidya@123`)

| Phone | Role |
|---|---|
| 9999999999 | Owner Rajesh |
| 9888888888 | Admin Sunita |
| 9777777777 | Accountant Vikas |
| 9666666666 | Teacher Priya |

Parent app (`/parent/login`): no parent logins in the seed. Open a student (e.g. Aarav Sharma, parent phone 9810000001, shared with Anaya) → **Make parent login** → use the slip's password.

The seed creates 9 students, sessions 2026-27 (current) and 2025-26 (closed), and fee amounts by class band.

## Testing inside a cloud container

1. Start local Postgres:

   ```bash
   service postgresql start
   ```

   The connection string is `postgresql://vidya:vidya@localhost:5432/<db>`.

2. Prisma refuses `migrate reset` when run by an AI. Create a new database instead:

   ```bash
   su postgres -c "createdb -O vidya vidyaN"
   ```

   Then run `prisma migrate deploy` and `tsx prisma/seed.ts` with `DATABASE_URL` pointing at it.

3. Run the API from `apps/api` with `node dist/main.js`. Load `../../.env` first, then override `DATABASE_URL` after it (otherwise `.env` wins).

4. Run the web app from `apps/web` with `npx next start -p 3000`. Kill old `next-server` processes first.

5. Playwright works out of the box (`require('playwright')`).
   - Login field: `input[autocomplete="tel-national"]`.
   - Next.js has its own `role=alert` (the route announcer), so do not select `[role=alert]` blindly.

6. Other notes:
   - `uuidgen` is not installed; use python's `uuid`.
   - Tests run with `pnpm --filter @vidya/api test` (node --test + tsx).

## Gotchas already hit

- The script is `pnpm db:deploy` → `migrate:deploy`, because `pnpm deploy` is a built-in pnpm command.
- Zod 4: use `z.partialRecord` for optional enum keys.
- Tailwind 4: put plain element styles in `@layer base`, or they override utilities.
- `createManyAndReturn` does not keep input order. Map rows back by a key.
- Pages must handle a school with no session yet: use `<NeedsSetup/>`.
- `Field` (in `ui.tsx`) gives its child an `id` and uses `<label htmlFor>`. If the control is inside a wrapper `<div>`, pass the same `id` to both Field and the control. In Playwright, use `getByLabel('Class', { exact: true })`.
- `serverApi()` turns an API 404 into `notFound()`. Do not wrap it in try/catch, or the not-found page is swallowed.
- Phone: grids that hold tables need `grid-cols-[minmax(0,1fr)]`, and the table gets its own `overflow-x-auto`.
