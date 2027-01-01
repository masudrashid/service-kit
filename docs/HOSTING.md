# Hosting

## What the site needs
One Linux server or service that can **keep a Node.js 24+ process running** and has a **permanent disk** for the database and photos.
Run one process per site. One site used about 100 MB of memory in a local production-mode test, so 1 GB is a sensible start.

These do **not** work: static hosting (GitHub Pages, Netlify), serverless hosting (Vercel), and shared hosting without Node.js 24.

## Options
Prices were looked up on 1 January 2027, mostly on comparison sites, and exclude tax. Check the provider's own page before you quote one.

| Option | About, per month | Choose it when |
|---|---|---|
| **AWS Lightsail** | $7 (1 GB), $12 (2 GB), US prices | you want AWS with a fixed price. **Good default for one client** |
| **AWS EC2** (the project's decision so far) | depends on server, disk, IP address and traffic | the client already uses AWS or needs its other services |
| **DigitalOcean** | $6 (1 GB), $12 (2 GB) | you want a simple server outside AWS |
| **Hetzner** | from about €5.50 in Europe | the lowest price matters and visitors are in Europe; check the Singapore price for visitors in Asia |
| **Render, paid** | $7 plus $0.25 per GB of disk | nobody wants to look after a server |
| **Render, free** | $0 | demos only: it sleeps, and edits are lost |

For visitors in Bangladesh, pick a region such as Singapore or Mumbai. Also budget for the domain name, email sending and backup storage.
Several small sites can share one server (own folder in `sites/`, `PORT`, service and nginx file each), but then they also fail together.

## Set up a server (Lightsail, EC2, DigitalOcean, Hetzner)
> The app side (production settings, restore, sign-in through a proxy, `SITE_URL`) was tested locally. The server commands below have not been run on a
> real server yet: rehearse them on a test address first.

Example: Ubuntu 24.04, site `city-mechanic`, domain `example.com`.

1. **Server.** Give it a fixed IP address. In the firewall allow 80 and 443 for everyone and 22 only for you; port 8000 stays closed.
   Point the domain's A records (`example.com` and `www`) to the IP address.
2. **Software.**
   ```
   curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
   sudo apt install -y nodejs git nginx certbot python3-certbot-nginx
   sudo useradd --system --create-home --shell /bin/bash servicekit
   sudo install -d -o servicekit -g servicekit /srv/servicekit
   ```
3. **Code**, as that user (`sudo -iu servicekit`). `sites/city-mechanic/` must be in the repository or copied to the server.
   ```
   git clone <repository> /srv/servicekit && cd /srv/servicekit && npm ci --omit=dev
   ```
4. **Settings** in `/srv/servicekit/sites/city-mechanic/.env`, then `chmod 600` that file. Use a new secret, not the one from your computer:
   ```
   PORT=8000
   NODE_ENV=production
   SESSION_SECRET=<48 random bytes; .env.example has the command>
   TRUST_PROXY=1
   SITE_URL=https://www.example.com
   ```
   For email, add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` (see `.env.example`).
   Without SMTP settings, enquiries are saved but nobody gets an email. A new Amazon SES account can only send to verified addresses
   until AWS approves it, so ask early.
5. **Content.** Bring what you prepared on your computer:
   ```
   npm run backup -- --site city-mechanic                                        on your computer
   scp -r sites/city-mechanic/backups/backup-<time> <server>:/tmp/city-mechanic  on your computer
   npm run restore -- /tmp/city-mechanic --site city-mechanic                 on the server, as servicekit
   ```
   Then delete `/tmp/city-mechanic`. Admin accounts come along, so set a new password with `create-admin`.
   To start from the sample content instead: `npm run seed -- --site city-mechanic`.
6. **Keep it running:** `/etc/systemd/system/city-mechanic.service`
   ```
   [Unit]
   Description=Website city-mechanic
   After=network.target

   [Service]
   User=servicekit
   WorkingDirectory=/srv/servicekit
   Environment=SITE=city-mechanic
   ExecStart=/usr/bin/node src/server.js
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```
   `sudo systemctl enable --now city-mechanic`; messages: `journalctl -u city-mechanic -f`.
7. **nginx and HTTPS:** `/etc/nginx/sites-enabled/city-mechanic`
   ```
   server {
     listen 80;
     server_name example.com www.example.com;
     client_max_body_size 13m;
     location / {
       proxy_pass http://127.0.0.1:8000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```
   `sudo nginx -t && sudo systemctl reload nginx && sudo certbot --nginx -d example.com -d www.example.com`.
   Signing in only works over HTTPS, so do not test it before this step.
8. **Backups.** Schedule them and copy them off the server: [BACKUPS.md](BACKUPS.md).
9. **Check:** sign in, upload a photo, send an enquiry and receive its email, open `/sitemap.xml` (it must show the real domain), restart the
   server and see that the site comes back. Add a free uptime monitor.

**Update the code:** `npm run backup -- --site city-mechanic`, `git pull`, `npm ci --omit=dev`, `sudo systemctl restart city-mechanic`. Database changes are
applied at the start. Install system updates every month.

## Render
**Free demo:** choose **New > Blueprint**; `render.yaml` does the rest from `main`. Fill in `ADMIN_USERNAME`, a strong `ADMIN_PASSWORD` and optionally
`DEMO_WHATSAPP`. Another site: change `SITE`. Everything resets when the service restarts or sleeps. A service made for the Django version may
have to be created again.

**Paid, for a real site** (not tried yet): a paid web service with a disk at `/var/data`, `DATA_DIR=/var/data`, `BACKUP_DIR=/var/data/backups`, the production
settings from step 4, build command `npm ci`, start command `npm start`. Run `npm run seed` or a restore once in its Shell. Copy backups
elsewhere too: that disk is the same one.
