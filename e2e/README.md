# Edge-case tests (API + browser)

Written for a Linux test machine with a local PostgreSQL (`vidya` user) and Playwright. They change data, so each one needs a **fresh, seeded** database. Never point them at real school data.

| File | What it checks |
|---|---|
| `edge.js` | 138 checks: who can call what (roles, no login), login lock, turned-off staff, fees (double click, over-pay, bad amounts, cancel and money back, no duplicate bills), attendance (future, Sunday, holiday, wrong or missing students, someone else saved), students (same admission no., bad input, `<script>` names, TC with dues, rejoin after TC, roll numbers), import limits, parent app (other family), **a second school cannot read or change this school's data**, garbage input. |
| `edge-ny.js` | Next school year: order of steps, plan input, a student joining or leaving after planning, start a day early, two people pressing Start at once, old year read-only, new year attendance and bills. |
| `edge2.js` | Receipts taken at the same moment (no gaps, no repeats), Admit pressed twice, import undo. |
| `flowsite.js` | School website: public pages without login, no parent-login link, owner edits Settings → School website (theme, photos, notices, gallery, bad map link), other roles kept out, fake image refused, changes show at once, lightbox, enquiry on a phone lands in Admissions (no duplicate, bot refused), TC check, Hindi. Takes a screenshot folder first; needs apps/site on :3001 (or `SITE=<url>`) on the same database. |
| `flowr1e.js` | Browser flow with screenshots: My class, My password, Backup, Who owes on a phone, the full next-year steps, old dues at the counter. |

Run (API on :4000 and web on :3000 already running on that database):

```bash
node e2e/edge.js <database-name>
```

`flowr1e.js` takes a screenshot folder first: `node e2e/flowr1e.js shots <database-name>`.
