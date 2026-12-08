# Starting a real school on Vidya

Use this for the real school, with no demo data. The site is online (see [DEPLOY.md](DEPLOY.md)) or you are trying it on your computer with a **new, empty** database.

## Before the first day (owner + office, about 2 hours)

**1. Make the school and the owner login** (once, by whoever set up the server):

```bash
pnpm school:create "Sunrise Public School" "Owner name" 9876543210 "a-strong-password"
```

On the server, put `sudo -u vidya -H` in front. Do **not** run `pnpm db:seed`: that is the demo school.

**2. Owner logs in** with that phone and password, then:

- [ ] **My password**: change it to one only you know.
- [ ] **Setup wizard**, 4 steps:
  1. About your school: name, city, board. (Logo, address and UDISE+ code go in **School details** later.)
  2. Session and classes: this year's dates (e.g. 1 Apr to 31 Mar) and every class and section you run.
  3. Fees: amount per class for each fee head (Tuition, Transport, Annual charges…), due day, late fine, sibling discount.
  4. Your team: add the office person, the accountant and every teacher (name, phone, role). Each gets a first password; they change it at first login.
- [ ] **School details**: add address, phone and UDISE+ code; they print on receipts and TCs.

**3. Students** (office):

- [ ] **Students → Import from Excel**: download our blank sheet, fill one row per student (name, class, section, admission no., parent name, phone, date of birth, RTE, bus), upload. Fix the rows it marks red and upload again.
- [ ] **Students → Roll numbers**: give roll numbers class by class (**Number A–Z by name** does a class in one click).
- [ ] **Attendance → Class teachers**: pick the class teacher of each class.
- [ ] **Fees → Fee structure**: check amounts once more. Mark RTE students and bus students on their profile if the sheet missed it.
- [ ] Students who paid some fees before Vidya: collect it at **Fees → Collect** with the date and mode, so the receipt book and Vidya agree. (Or start from the current month and keep the old register for earlier months.)

**4. Try it once** before parents come:

- [ ] **Fees → Make bills** for this month.
- [ ] Take ₹10 from one student at **Fees → Collect**, print the receipt on the counter printer (A5 or A4), then open it and press **Cancel receipt** (it asks why). Check it shows in **Audit log**.
- [ ] One teacher takes attendance on their phone for their class.

## First day

- [ ] Every teacher logs in **on their own phone, with internet, once**. Vidya then keeps their class list on the phone, so attendance works even when the internet drops later.
- [ ] Teachers take attendance by 10 am. Office checks **Attendance** for classes not done.
- [ ] Counter collects fees only through Vidya (no paper receipts in parallel).
- [ ] At closing: **Fees → Day book**, match cash in hand with the day's total.

## First week

- [ ] Owner checks **Dashboard** every evening: attendance, collection, overdue.
- [ ] Turn on **parent logins** class by class (**Students → Parent logins**). Parents see attendance, fees due and receipts on their phone.
- [ ] Add holidays in **Attendance → Holidays** so those days are not counted as absent.

## School website (before telling parents)

- [ ] **Settings → School website**: pick a colour, upload the logo and real photos (building, classes, events), and change **every line** of the sample text. Write only numbers and claims the school can prove.
- [ ] **Contact** tab: phone, WhatsApp, address and the Google Maps link.
- [ ] **Admissions** tab: turn admissions on or off, steps and documents. Turn on the fee table only if the fee structure is final.
- [ ] Use only photos the school may share; no close-up faces of children without parents' consent.
- [ ] Open the website on a phone and check every page. Enquiries arrive in **Admissions** with source Website: call them back within two working days.

## Every month

- [ ] 1st–5th: **Fees → Make bills** for the month.
- [ ] **Fees → Who owes → Download list** and call parents with overdue fees.
- [ ] Owner: **Backup** → download all files, keep them on a pen drive or Google Drive.

## End of the year (March)

- [ ] About 6 weeks before the year ends (February), the Dashboard says so. Open **Next school year** (also under School details):
  1. Make next year's session (classes, class teachers and fee amounts are copied).
  2. Decide each class: everyone moves up by default; change those who stay or leave. The last class passes out.
  3. On the first day of the new session (e.g. 1 April) or later, press **Start**. Steps 1–2 can be done weeks before. Unpaid fees of the old year stay with each student, marked with the old year's name, and are collected at the counter as usual.
- [ ] Update fee amounts for the new year in **Fees → Fee structure**.
- [ ] Students who left: **Leaves school / TC** on their profile.
