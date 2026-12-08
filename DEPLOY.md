# Put Vidya online (AWS Lightsail, Mumbai)

This is the plan we picked for **one school**: one small Lightsail server for the app, and a Lightsail **managed** PostgreSQL database (AWS keeps daily backups of it). All of it in the **Mumbai** region, so the app is fast in India.

| Part | What to buy | About |
|---|---|---|
| App server | Lightsail **Linux/Unix → Ubuntu 24.04 LTS**, plan **2 GB RAM** | $12 a month |
| Database | Lightsail **Database → PostgreSQL 16**, plan **Standard** (1 GB) | $15 a month |
| Domain | e.g. `school-name.in` from any registrar | ₹800–1,200 a year |
| HTTPS | Let's Encrypt (the script sets it up) | free |

Total about **$27 a month + 18% GST ≈ ₹2,700 a month, ≈ ₹33,000 a year**, domain included. Prices change; check the Lightsail page before you buy.

> Everything below was written for Ubuntu 24.04 on Lightsail. The scripts were checked for errors but have **not yet been run on a real AWS account**. Do the first deploy on a test domain or a sub-domain like `test.school-name.in`.

---

## Step 1. Make the database

1. AWS console → **Lightsail** → **Databases** → **Create database**.
2. Region: **Mumbai (ap-south-1)**. Engine: **PostgreSQL 16**. Plan: **Standard**.
3. **Specify login credentials**: user name `vidya`, and let AWS make a strong password. **Copy the password into a safe place now.** You need it once, in Step 4. Never share it in chat or e-mail.
4. **Master database name**: `vidya`.
5. Name the database `vidya-db` and create it. It takes about 15 minutes.
6. When it is ready, open it → **Connectivity & security** → copy the **Endpoint** (looks like `ls-abc123….ap-south-1.rds.amazonaws.com`). Keep **Public mode** **off**: only your Lightsail server can reach it.

## Step 2. Make the server

1. Lightsail → **Instances** → **Create instance**.
2. Region: **Mumbai**, same zone as the database if offered. Platform **Linux/Unix**, blueprint **OS Only → Ubuntu 24.04 LTS**. Plan **2 GB RAM**.
3. Name it `vidya-app` and create it.
4. **Networking** tab → **Create static IP** and attach it to `vidya-app`. Note the IP.
5. Same tab → **IPv4 Firewall** → add rule **HTTPS (443)**. (SSH 22 and HTTP 80 are open already.)

## Step 3. Point the domain

At your domain registrar, add an **A record**: name `@` (or `test` for `test.school-name.in`) → the static IP. It can take 10 minutes to a few hours to work everywhere.

## Step 4. Copy the code and run the setup script

On your computer (PowerShell), download the server key from Lightsail (**Account → SSH keys**), then copy the ZIP to the server. Put your key file, IP and ZIP name in place:

```bash
scp -i LightsailDefaultKey-ap-south-1.pem vidya-r1-complete.zip ubuntu@13.200.0.10:~
```

```bash
ssh -i LightsailDefaultKey-ap-south-1.pem ubuntu@13.200.0.10
```

Now on the server:

```bash
sudo apt-get update && sudo apt-get install -y unzip
```

```bash
sudo unzip -o ~/vidya-r1-complete.zip -d /opt
```

```bash
sudo cp /opt/vidya/.env.example /opt/vidya/.env && sudo nano /opt/vidya/.env
```

In `.env`, set **only** the two database lines. Use the user, password and endpoint from Step 1:

```
DATABASE_URL="postgresql://vidya:PASSWORD@ENDPOINT:5432/vidya?sslmode=require"
DIRECT_URL="postgresql://vidya:PASSWORD@ENDPOINT:5432/vidya?sslmode=require"
```

If the password has symbols like `@ # / ? %`, they must be URL-encoded (for example `@` → `%40`). Easiest: in Lightsail, set a password made of letters and numbers only.

Save (`Ctrl+O`, Enter, `Ctrl+X`). Leave the other lines; the script fills them in (`JWT_SECRET`, `NODE_ENV`, `API_URL`, `WEB_ORIGIN`). Then run, with your domain and e-mail:

```bash
cd /opt/vidya && sudo bash deploy/setup-server.sh school-name.in you@example.com
```

It installs Node 22, nginx and the HTTPS certificate, makes the tables (`pnpm db:deploy`), builds the app and starts it as two services that start again by themselves after a crash or reboot. At the end it prints `API: OK` and `Web: OK`.

**If the database refuses the SSL connection** (an error about a certificate), add the AWS certificate the script downloaded to both database lines, then run the script again:

```
...?sslmode=require&sslcert=/etc/vidya/rds-ca.pem
```

## Step 5. Make the real school (no demo data)

**Never run `pnpm db:seed` on the live database.** It makes demo logins with the password `vidya@123`.

Make the school and its owner login (use the owner's real phone and a strong password):

```bash
cd /opt/vidya && sudo -u vidya -H pnpm school:create "Sunrise Public School" "Owner name" 9876543210 "a-strong-password"
```

Then follow **[FIRST-DAY.md](FIRST-DAY.md)**: log in as the owner, finish the setup wizard, add staff, import students.

The public school website is a separate app (`apps/site`); put it on Vercel with **[DEPLOY-WEBSITE.md](DEPLOY-WEBSITE.md)**. This server runs only the Vidya app (staff and parents). Set `SITE_URL=<website address>` in `/opt/vidya/.env` so Settings → School website can open it. Fill **Settings → School website** before sharing the website with parents.

## After that: a new version

Copy the new ZIP to the server (same `scp` as above), then:

```bash
sudo unzip -o ~/vidya-NEW.zip -d /opt
```

```bash
cd /opt/vidya && sudo bash deploy/update.sh
```

`.env` is not in the ZIP, so your settings stay. `update.sh` adds new tables and columns (`pnpm db:deploy`; every migration in this repo keeps existing data), builds, restarts and checks both parts. Do it after school hours.

## Day to day

| What | Command (on the server) |
|---|---|
| Is it running? | `sudo systemctl status vidya-api vidya-web` |
| Last errors of the API | `sudo journalctl -u vidya-api -n 100` |
| Last errors of the web | `sudo journalctl -u vidya-web -n 100` |
| Restart | `sudo systemctl restart vidya-api vidya-web` |
| Owner forgot the password | `cd /opt/vidya && sudo -u vidya -H pnpm --filter @vidya/db run reset-password 9876543210 "new-pass-123"` |
| Server updates (monthly) | `sudo apt-get update && sudo apt-get upgrade -y`, then `sudo reboot` |

## Backups

- **Automatic:** Lightsail keeps daily snapshots of the database for 7 days, and can restore to any minute in that time (Database → **Backups**). Try a restore once into a new database so you know how.
- **Your own copy:** the owner downloads **Settings → Backup** once a month (Excel files and one full file) and keeps it on a pen drive or Google Drive.
- **Server:** nothing to back up; the code is in the ZIP and all data is in the database. You can also turn on automatic snapshots for the instance.

## Checklist before real school data

- [ ] Database is in Mumbai, **Public mode off**.
- [ ] `https://` works and `http://` sends you to `https://`.
- [ ] No demo users on the live database (`9999999999` and so on cannot log in).
- [ ] Owner changed the password once from **My password**.
- [ ] Receipts print from the counter computer (Chrome → Print → A5 or A4).
- [ ] Teachers opened the site on their phones once with internet, so attendance also works when the internet drops.
- [ ] First monthly **Backup** downloaded.

## Notes for later

- One app server only. The "5 wrong passwords → wait 15 minutes" lock lives in the API's memory (`apps/api/src/auth/login-limiter.ts`); move it to the database before running two servers.
- `API_URL` is read when the web app is **built**. The script sets it to `http://127.0.0.1:4000`; leave it.
- Neon or another Postgres also works: put its strings in `DATABASE_URL` / `DIRECT_URL` and run the same script.
