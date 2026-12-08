# Put the school website online (Vercel, free preview)

The website is its own app (`apps/site`). It reads the same Neon database as Vidya, so:
- changes in **Vidya → Settings → School website** show on the website on the next page view;
- an enquiry sent on the website shows up in **Vidya → Admissions** (source "Website").

The Vidya app for staff (`apps/web` + `apps/api`) stays on your computer for now (later on the server, see `DEPLOY.md`). Putting the website on Vercel does not change it.

> Vercel's free plan (Hobby) is for personal, non-commercial projects. Use it for a preview. For the real school website use Vercel Pro, or run the website on the school's own server later.

## Before you start
- Your Neon database is up to date: on your computer run `pnpm db:deploy` (adds the website tables).
- In Vidya, fill **Settings → School website** (or keep the sample text for a preview).
- A GitHub account and a Vercel account (sign up at vercel.com with GitHub).

## Step 1. A separate, limited database login for the website (once)

The website must not use your main Neon password: that one can read fees, phone numbers and passwords. Make a login that can only read what the website shows and add enquiries:

1. Open `deploy/website-db-role.sql`. Replace `CHANGE-ME` with a long random password (letters and numbers, 24+ characters). Keep it somewhere safe; do not put it in any file in this project.
2. Neon dashboard → your project → **SQL Editor** → pick the database Vidya uses → paste the whole file → **Run**.
3. Neon → **Connect** → Role: `vidya_site` → **Pooled connection** on → copy the connection string. (If Neon asks for the password, it is the one from step 1.) This is the website's `DATABASE_URL`.

Run the same SQL again after a future database update if the website shows "This website is being set up". Running it twice is safe (it does not change the password).

## Step 2. Put the code on GitHub
Make a **private** repository on GitHub and push this project to it. `.env` is never uploaded (it is in `.gitignore`); check that once on GitHub.

## Step 3. Make the Vercel project
1. vercel.com → **Add New… → Project** → import your repository.
2. **Root Directory**: click Edit → choose `apps/site`. Leave "Include files outside the root directory" on.
3. Framework: Next.js (found by itself). Build and install commands come from `apps/site/vercel.json`; do not change them.
4. **Environment Variables** (Production and Preview):

| Name | Value |
|---|---|
| `DATABASE_URL` | the `vidya_site` pooled string from step 1 |
| `STAFF_URL` | address of the Vidya app for the "Staff login" link. Until Vidya is online, put `https://example.com` or leave it out (the link then points to your own computer). |
| `SITE_SCHOOL_ID` | leave out (one school) |

5. **Deploy**. It takes 2–3 minutes. Vercel gives an address like `https://your-school.vercel.app`.

The website runs in Singapore (`sin1` in `vercel.json`), next to a Neon database in Singapore (`ap-southeast-1`). If your Neon project is in another region, change `regions` in `apps/site/vercel.json` to the nearest Vercel region.

## Step 4. Check it
- Open every page on a phone: Home, About, Admissions, Notices, Gallery, Contact, Verify a TC.
- Send a test enquiry; it appears in Vidya → Admissions on your computer. Mark it **Not joining** afterwards.
- In your local `.env`, set `SITE_URL="https://your-school.vercel.app"` and restart Vidya: the **Open the website** button in Settings → School website now opens it.

## Later
- **New code**: push to GitHub; Vercel builds and publishes by itself.
- **Own domain** (e.g. `www.school.in`): Vercel project → Settings → Domains → add it and follow the DNS steps shown there.
- **Problems**: Vercel project → **Logs**. "permission denied" → run the SQL from step 1 again. "This website is being set up" → `DATABASE_URL` is wrong or the database has no school yet.
