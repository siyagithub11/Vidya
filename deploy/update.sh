#!/usr/bin/env bash
# After unzipping new code over /opt/vidya:
#   sudo bash deploy/update.sh
# Keeps .env and the database; adds new tables/columns; restarts the app.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run with sudo"; exit 1; }
APP="$(cd "$(dirname "$0")/.." && pwd)"
chown -R vidya:vidya "$APP"; chmod 600 "$APP/.env"
sudo -u vidya -H bash "$APP/deploy/build.sh"
systemctl restart vidya-api vidya-web
sleep 4
curl -fsS http://127.0.0.1:4000/api/health && echo " API OK" || { echo "API not answering: sudo journalctl -u vidya-api -n 50"; exit 1; }
curl -fsS -o /dev/null http://127.0.0.1:3000/login && echo "Web OK" || { echo "Web not answering: sudo journalctl -u vidya-web -n 50"; exit 1; }
