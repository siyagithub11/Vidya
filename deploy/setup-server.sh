#!/usr/bin/env bash
# One-time setup of a fresh AWS Lightsail Ubuntu 24.04 server for Vidya.
# Run from the unzipped code folder (/opt/vidya):
#   sudo bash deploy/setup-server.sh school.example.in you@example.com
# Safe to run again: each step checks what is already done.
set -euo pipefail

DOMAIN="${1:-}"; EMAIL="${2:-}"
if [[ $EUID -ne 0 || -z "$DOMAIN" || -z "$EMAIL" ]]; then
  echo "Usage: sudo bash deploy/setup-server.sh <domain> <email for HTTPS notices>"; exit 1
fi
APP="$(cd "$(dirname "$0")/.." && pwd)"
ENV="$APP/.env"
say() { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }

say "1/9 Swap (so the build does not run out of memory)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "2/9 System packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl unzip nginx certbot python3-certbot-nginx ufw

say "3/9 Node.js 22 and pnpm"
if ! node -v 2>/dev/null | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
corepack enable
corepack prepare pnpm@10.28.0 --activate

say "4/9 App user and folder"
id vidya >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin vidya
mkdir -p /etc/vidya
curl -fsSL -o /etc/vidya/rds-ca.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem || echo "(could not download the AWS database certificate; see DEPLOY.md if the database refuses SSL)"
chmod 644 /etc/vidya/rds-ca.pem 2>/dev/null || true

say "5/9 Settings file (.env)"
if [[ ! -f "$ENV" ]]; then
  cp "$APP/.env.example" "$ENV"
  echo "Made $ENV from .env.example."
  echo "Open it (sudo nano $ENV), put in DATABASE_URL and DIRECT_URL, then run this script again."
  exit 1
fi
if grep -q 'USER:PASSWORD@' "$ENV"; then
  echo "DATABASE_URL in $ENV is still the example. Put in your database address, then run this script again."; exit 1
fi
setkey() { # setkey NAME value: replace or add a line, without printing the value
  if grep -q "^$1=" "$ENV"; then sed -i "s|^$1=.*|$1=\"$2\"|" "$ENV"; else echo "$1=\"$2\"" >> "$ENV"; fi
}
if grep -q '^JWT_SECRET="change-me' "$ENV" || ! grep -q '^JWT_SECRET=' "$ENV"; then
  setkey JWT_SECRET "$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
  echo "Made a new random JWT_SECRET."
fi
setkey NODE_ENV production
setkey PORT 4000
setkey API_URL "http://127.0.0.1:4000"
setkey WEB_ORIGIN "https://$DOMAIN"
chown -R vidya:vidya "$APP"
chmod 600 "$ENV"

say "6/9 Install, update the database, build (takes a few minutes)"
sudo -u vidya -H bash "$APP/deploy/build.sh"

say "7/9 Services that start on boot and restart after a crash"
cat > /etc/systemd/system/vidya-api.service <<UNIT
[Unit]
Description=Vidya API
After=network-online.target
Wants=network-online.target

[Service]
User=vidya
WorkingDirectory=$APP/apps/api
EnvironmentFile=$ENV
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/vidya-web.service <<UNIT
[Unit]
Description=Vidya web
After=vidya-api.service

[Service]
User=vidya
WorkingDirectory=$APP/apps/web
EnvironmentFile=$ENV
ExecStart=$APP/apps/web/node_modules/.bin/next start -p 3000 -H 127.0.0.1
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable vidya-api vidya-web
systemctl restart vidya-api vidya-web

say "8/9 Web server (nginx) and firewall"
cat > /etc/nginx/sites-available/vidya <<NGINX
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 20m;   # Excel uploads

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }
}
NGINX
ln -sf /etc/nginx/sites-available/vidya /etc/nginx/sites-enabled/vidya
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null

say "9/9 HTTPS certificate (free, renews by itself)"
if certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --redirect --non-interactive; then
  echo "HTTPS is on."
else
  echo "Could not get the certificate. Check that $DOMAIN points to this server's static IP, wait 10 minutes, then run:"
  echo "  sudo certbot --nginx -d $DOMAIN -m $EMAIL --agree-tos --redirect"
fi

sleep 3
if curl -fsS http://127.0.0.1:4000/api/health >/dev/null; then echo "API: OK"; else echo "API: not answering. See: sudo journalctl -u vidya-api -n 50"; fi
if curl -fsS -o /dev/null http://127.0.0.1:3000/login; then echo "Web: OK"; else echo "Web: not answering. See: sudo journalctl -u vidya-web -n 50"; fi
echo
echo "Done. Open https://$DOMAIN/login"
