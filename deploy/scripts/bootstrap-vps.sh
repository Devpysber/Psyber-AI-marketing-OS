#!/usr/bin/env bash
# Bootstrap a fresh Hostinger Ubuntu 22.04 VPS for Psyber Marketing OS.
# Run as root or with sudo.
set -euo pipefail

DOMAIN="${DOMAIN:?set DOMAIN=yourdomain.com}"
API_DOMAIN="${API_DOMAIN:-api.$DOMAIN}"
GRAFANA_DOMAIN="${GRAFANA_DOMAIN:-grafana.$DOMAIN}"
ADMIN_EMAIL="${ADMIN_EMAIL:?set ADMIN_EMAIL=you@example.com}"

echo "==> updating system"
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg lsb-release ufw fail2ban unattended-upgrades \
                   certbot python3-certbot-nginx git

echo "==> installing docker"
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker

echo "==> firewall (UFW)"
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> fail2ban"
systemctl enable --now fail2ban

echo "==> unattended-upgrades"
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "==> swap file (2G) if none"
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

echo "==> creating deploy user"
if ! id psyber >/dev/null 2>&1; then
  useradd -m -s /bin/bash -G docker psyber
  mkdir -p /home/psyber/.ssh && chmod 700 /home/psyber/.ssh
  if [ -f /root/.ssh/authorized_keys ]; then
    cp /root/.ssh/authorized_keys /home/psyber/.ssh/
    chown -R psyber:psyber /home/psyber/.ssh
    chmod 600 /home/psyber/.ssh/authorized_keys
  fi
fi

echo "==> disabling root SSH login"
sed -i 's/^#*PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl reload ssh || systemctl reload sshd

echo "==> preparing app dir"
install -d -o psyber -g psyber /srv/psyber
cd /srv/psyber

echo "==> Let's Encrypt (issue certs)"
certbot certonly --standalone --non-interactive --agree-tos -m "$ADMIN_EMAIL" \
  -d "$DOMAIN" -d "$API_DOMAIN" -d "$GRAFANA_DOMAIN" || \
  echo "certbot failed — issue certs manually with: certbot --nginx -d $DOMAIN -d $API_DOMAIN -d $GRAFANA_DOMAIN"

echo "==> certbot renew cron"
cat > /etc/cron.d/certbot-renew <<'EOF'
0 3 * * * root certbot renew --quiet --deploy-hook "docker exec psyber-nginx-1 nginx -s reload || true"
EOF

echo "==> DONE"
echo "Next:"
echo "  1. git clone <your-repo> /srv/psyber/app && cd /srv/psyber/app"
echo "  2. cp .env.example .env && vi .env  (set STRONG secrets, DB creds, keys)"
echo "  3. docker compose -f docker-compose.prod.yml up -d --build"
echo "  4. docker compose -f docker-compose.prod.yml exec api pnpm db:migrate:deploy"
echo "  5. curl -f https://$API_DOMAIN/api/v1/health"
