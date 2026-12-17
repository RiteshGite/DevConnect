# DevConnect · AWS deployment and recovery

[Frontend](frontend/README.md) · [Backend](backend/README.md) · [First deployment](#first-deployment) · [Release an update](#release-an-update) · [Rollback](#rollback) · [Troubleshooting](#troubleshooting)

**Runbook for one Ubuntu EC2 server, one public hostname and one Node process.** Use it to rebuild the environment, publish a change or diagnose a failure. The example hostname is `devconnect-hub.duckdns.org`. Replace it everywhere if you use another domain.

> [!IMPORTANT]
> **Returning to an existing server?** Start at [Inventory](#inventory). Confirm the active release directory, PM2 process and domain before making changes. The steps below describe a target configuration. They do not certify what is running on AWS.

| Reference point | Value when documented |
| --- | --- |
| Application baseline | [4adee76](https://github.com/RiteshGite/DevConnect/commit/4adee76f12978303875f4cc4c3ba7cfa2dc28b77) · December 2026 |
| Repository | [RiteshGite/DevConnect](https://github.com/RiteshGite/DevConnect) · branch `main` |
| Server assumptions | Ubuntu 24.04 LTS, user `ubuntu`, checkout `~/DevConnect`, Node.js 24 |
| Public entry point | `https://devconnect-hub.duckdns.org` |
| API process | `devconnect-backend` under PM2, port `7777` behind Nginx |
| Static files in this guide | `/var/www/devconnect/current` → a versioned directory under `releases/` |

Before reusing these instructions years later, check [Node support dates](https://nodejs.org/en/about/previous-releases), Ubuntu support, package lockfiles and service pricing. Test upgrades in a separate environment. Keep a record of the working commit, versions, domain, region and backup location outside the server. Store credentials separately.

## Mental model

```mermaid
flowchart TB
  DNS["DuckDNS · domain to Elastic IP"] -.-> Browser
  Browser["Browser"] -->|HTTPS 443| Proxy
  subgraph VM["EC2 · Ubuntu"]
    Proxy["Nginx · TLS and routing"]
    Proxy -->|pages and assets| Static["React dist files"]
    Proxy -->|API and socket traffic| Node["Express + Socket.IO · 7777"]
    PM["PM2 · restarts and logs"] -.-> Node
  end
  Node --> Mongo[("MongoDB Atlas")]
  Node --> Storage["S3 · profile photos"]
  Node --> AI["Gemini · assistant"]
  Node --> Checkout["Stripe · Checkout"]
  Checkout -->|signed webhook| Proxy
```

A browser downloads the React build once and makes requests as the user interacts. Nginx serves files and forwards the API path to Node. Socket.IO keeps a live channel for messages. Stripe can contact the server even after the buyer closes the browser. MongoDB and S3 hold the persistent data.

### The three addresses that must agree

| Setting | Local development | EC2 deployment |
| --- | --- | --- |
| Browser origin | `http://localhost:5173` | `https://devconnect-hub.duckdns.org` |
| Backend `FRONTEND_URL` | `http://localhost:5173` | `https://devconnect-hub.duckdns.org` |
| Frontend `VITE_BACKEND_URL` | `http://localhost:7777` | `/api` |

An **origin** is scheme, hostname and port. Use no trailing slash or `/api` on `FRONTEND_URL`. [Checkout](backend/src/routes/payment.js) appends its return paths to this value. [Vite](https://vite.dev/guide/env-and-mode) embeds its value at build time. Node reads its value on process startup.

| Public request | What handles it |
| --- | --- |
| `GET /profile` | Nginx returns `index.html` and React opens Profile |
| `GET /api/profile/view` | Express receives `GET /profile/view` |
| `/api/socket.io/` | Socket.IO receives `/socket.io/` including the query string |
| `POST /api/payment/webhook` | Express receives the signed body at `/payment/webhook` |
| `GET /payment-success?session_id=…` | Browser renders the success screen and sends the session ID for verification |

## Inventory

Run these read-only checks **on an existing EC2 server**. A fresh server can skip this section.

```bash
whoami
pwd
node -v
npm -v
pm2 list
pm2 describe devconnect-backend
git -C ~/DevConnect status -sb
git -C ~/DevConnect rev-parse HEAD
sudo nginx -t
sudo nginx -T 2>/dev/null | grep -E 'server_name |root /var/www|proxy_pass '
readlink -f /var/www/devconnect/current
sudo certbot certificates
```

Record the actual PM2 working directory, script path and Nginx document root. Older deployments may serve files directly from `/var/www/devconnect`. Do not change a working root until a complete release exists at the new location. Keep the existing HTTPS configuration and certificate paths. Never paste unredacted environment output or session IDs into issues.

## First deployment

### 1. Provision the server and DNS

**In AWS**, choose a region close to your users and database. Mumbai (`ap-south-1`) is an example. Check pricing and set a budget alert. Account credits, storage, snapshots, network usage and public IPv4 charges vary.

1. Launch an Ubuntu 24.04 LTS x86-64 instance in a public subnet with internet access. A `t3.small` is a reasonable starting point for a small demo with on-server builds. Monitor memory and CPU. Use encrypted gp3 storage, for example 20 GiB.
2. Create an SSH key pair and store the private file locally. For SSH, allow TCP 22 only from your current public IP (`/32`). Allow TCP 80 and 443 for web traffic. Keep 5173, 7777 and 27017 private. Permit required outbound DNS and service traffic.
3. Allocate and associate an Elastic IP. Point your DuckDNS subdomain or DNS A record at it. Remove stale IPv6 records unless the site also serves IPv6. Wait until DNS resolves to the correct server.
4. Add the EC2 outbound address to the Atlas **project IP access list**. For this public-instance example that is the Elastic IP. Create a database user scoped to the application database. Confirm the cluster supports transactions and arrange a backup before starting the app.

References · [Launch EC2](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-launch-instance-wizard.html) · [Security group rules](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-rules-reference.html) · [Elastic IP billing](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/elastic-ip-addresses-eip.html) · [DuckDNS](https://www.duckdns.org/) · [Atlas access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)

**On your laptop**, substitute your actual key path and address. Verify the SSH host fingerprint before trusting a new host.

```bash
chmod 400 ~/Downloads/devconnect-key.pem
getent ahostsv4 devconnect-hub.duckdns.org
ssh -i ~/Downloads/devconnect-key.pem ubuntu@devconnect-hub.duckdns.org
```

### 2. Install the runtime

**On EC2**, run the following as `ubuntu`. Use `sudo` only for system operations. NVM installs Node for the current user. Running PM2 as root would create a separate process list.

```bash
sudo apt update
sudo apt install -y git nginx curl ca-certificates build-essential openssl
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh -o /tmp/devconnect-nvm-install.sh
less /tmp/devconnect-nvm-install.sh
```

Review the installer against the [NVM project](https://github.com/nvm-sh/nvm#installing-and-updating). Press `q` to leave the viewer. Run the installer in the same shell.

```bash
bash /tmp/devconnect-nvm-install.sh
source ~/.bashrc
command -v nvm
nvm install 24
nvm alias default 24
nvm use 24
npm install -g pm2
node -v
npm -v
pm2 --version
nginx -v
```

Expect `nvm` and a Node version beginning with `v24.`. If the shell cannot find NVM, load it in the current session.

```bash
export NVM_DIR="$HOME/.nvm"
test -s "$NVM_DIR/nvm.sh" && source "$NVM_DIR/nvm.sh"
command -v nvm
```

### 3. Get the source and prepare services

```bash
cd ~
git clone --branch main https://github.com/RiteshGite/DevConnect.git
cd ~/DevConnect
git log -1 --oneline
git status -sb
cd backend
npm ci --omit=dev
umask 077
touch .env
chmod 600 .env
nano .env
```

Copy the [backend environment template](backend/README.md#run-locally), replacing every placeholder. Use production-specific credentials and a separate database. Start Stripe in sandbox mode. For this host the two networking lines must read as follows.

```dotenv
PORT=7777
FRONTEND_URL=https://devconnect-hub.duckdns.org
```

Save in nano with Ctrl+O, Enter, Ctrl+X. Restore the normal creation mask before building public files.

```bash
umask 022
grep -E '^(PORT|FRONTEND_URL)=' .env
git check-ignore .env
```

**Database.** The URI includes the database name, for example `/devConnect`. Confirm backups, the correct cluster and database user. Review [startup index cleanup](backend/src/config/database.js) before first boot. It attempts to drop `emailId_1`. That code does not rename legacy fields.

**Images.** Reuse a configured bucket or create a dedicated S3 bucket. Set its region and name. New objects use the `profile/` prefix. Limit write and delete permissions to the intended objects. The UI displays the stored URL, so confirm the image delivery policy separately. A private object URL requires a compatible delivery mechanism such as signed URLs, which would need code changes. Avoid exposing the entire bucket.

[The current client](backend/src/config/s3.js) passes `AWS_ACCESS_KEY` and `AWS_SECRET_KEY` explicitly. For long-term hosting prefer an EC2 instance role and update the client to use the [AWS credential provider chain](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html). Attaching a role alone will not replace the explicit credential object.

**AI and payments.** Configure a working Gemini key and a Stripe sandbox API key. Configure the webhook signing secret after HTTPS is available. Never put these keys in frontend files, Git, screenshots or shell history. Review the [backend production checklist](backend/README.md#production-review) before allowing real users or live payments.

### 4. Start the API and arrange reboot recovery

```bash
cd ~/DevConnect/backend
pm2 start src/app.js --name devconnect-backend
pm2 status
pm2 logs devconnect-backend --lines 40 --nostream
curl -i http://127.0.0.1:7777/profile/view
pm2 startup
```

The guest request should return 401. If it cannot connect, stop and investigate before changing Nginx. Copy and run the exact privileged command printed by `pm2 startup`, then run `pm2 save`. [PM2 startup documentation](https://pm2.keymetrics.io/docs/usage/startup/) explains how to regenerate the service after changing Node versions.

Use one process. The current [socket implementation](backend/src/utils/socket.js) keeps presence and rooms in memory. Multiple workers need shared event delivery and coordinated presence.

### 5. Build and publish the frontend

```bash
cd ~/DevConnect/frontend
npm ci
VITE_BACKEND_URL=/api npm run build
test -s dist/index.html
```

Vite builds a static site. No public Vite development server is needed. The inline environment variable applies to this build only. Repeat it on each release.

**Publish block** — run after a successful build. A symbolic link lets Nginx switch between complete releases without mixing old and new files. Stop if a command fails. On an existing server check that `current` is absent or a symbolic link.

```bash
(
  set -eu
  cd ~/DevConnect/frontend
  test -s dist/index.html
  base=/var/www/devconnect
  release="$base/releases/$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%M%SZ)"
  sudo mkdir -p "$release"
  sudo cp -a dist/. "$release/"
  sudo chmod -R u=rwX,go=rX "$release"
  sudo ln -s "$release" "$base/current.next"
  sudo mv -Tf "$base/current.next" "$base/current"
  readlink -f "$base/current"
)
```

Nginx needs read and directory traversal permission. Keep `backend/`, `.env` and `.git` outside the web root. Preserve the previous release until verification succeeds.

### 6. Configure Nginx

On a fresh host open `sudo nano /etc/nginx/sites-available/devconnect`. Use this HTTP configuration before installing the certificate. On an existing HTTPS host adapt just the relevant locations and root inside the active site.

```nginx
map $http_upgrade $devconnect_connection {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name devconnect-hub.duckdns.org;
    root /var/www/devconnect/current;
    index index.html;
    client_max_body_size 6m;

    location /api/ {
        proxy_pass http://127.0.0.1:7777/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $devconnect_connection;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

- `map` belongs in Nginx’s HTTP context, outside `server`. Ubuntu’s standard enabled site includes support this. It requests an upgrade only when the client asks for one.
- The slash after `7777/` replaces the matched `/api/` prefix with `/`. Without it Express gets the wrong path. The [proxy rules](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass) and [WebSocket headers](https://nginx.org/en/docs/http/websocket.html) matter for chat.
- `try_files` serves real assets first, then hands unknown page paths to React. API requests must stay in their own location.
- 6 MiB leaves multipart overhead above the backend’s 5 MiB image limit. The application still enforces its own limit.

Enable the site once and validate before applying it.

```bash
sudo ln -s /etc/nginx/sites-available/devconnect /etc/nginx/sites-enabled/devconnect
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
curl -i -H 'Host: devconnect-hub.duckdns.org' http://127.0.0.1/api/profile/view
```

Expect the same 401 response as the direct backend call. HTML here means the request reached the wrong location. Do not enter credentials over plain HTTP.

### 7. Enable HTTPS

Confirm public DNS and inbound ports 80 and 443. The commands below use Ubuntu packages on a fresh host. Use one Certbot installation method per server.

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d devconnect-hub.duckdns.org --redirect
sudo nginx -t
sudo certbot renew --dry-run
systemctl list-timers --all | grep certbot
```

Follow Certbot’s prompts. TLS encrypts client traffic and proves control of the hostname. Keep the validation path reachable for renewals. Recheck [Certbot’s instructions](https://certbot.eff.org/instructions?ws=nginx&os=snap) if switching installation methods or OS versions.

### 8. Connect Stripe sandbox

In Stripe Workbench, create a webhook destination for your account using snapshot events. Use a name such as **DevConnect membership sandbox**.

| Field | Value |
| --- | --- |
| Event | `checkout.session.completed` |
| Destination URL | `https://devconnect-hub.duckdns.org/api/payment/webhook` |
| Signing secret | Copy from this destination to `STRIPE_WEBHOOK_SECRET` in `backend/.env` |
| Checkout cancellation | `https://devconnect-hub.duckdns.org/payment-cancel` |
| Successful browser return | `https://devconnect-hub.duckdns.org/payment-success?session_id={CHECKOUT_SESSION_ID}` |

The final two URLs are built by the backend. Only the webhook URL goes into the event destination. A Stripe CLI listener uses its own secret. Keep sandbox and live credentials separate. Read [Stripe webhook delivery](https://docs.stripe.com/webhooks) and [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment).

```bash
cd ~/DevConnect/backend
nano .env
pm2 restart devconnect-backend --update-env
pm2 logs devconnect-backend --lines 30 --nostream
```

If PM2 already supplies a conflicting variable, correct it at its source. Dotenv normally preserves existing process values. Create a **new** sandbox session to test changed redirect URLs. Existing sessions retain their original URLs.

## Verify a release

Run the public checks from a machine outside EC2.

```bash
site=https://devconnect-hub.duckdns.org
curl -I "$site/"
curl -I "$site/board/my"
curl -i "$site/api/profile/view"
```

| Test | Expected outcome |
| --- | --- |
| Home and deep link | Both return HTML over HTTPS. Static files load without 404s. |
| Guest profile API | 401 with an authentication message. A 200 HTML page here indicates incorrect proxy routing. |
| Signup, login, reload, logout | Profile after signup, Feed after login. Signed-in visits to `/` go to Feed. Logout opens Login. |
| Light and dark mode | Both work on mobile and desktop. The selected mode survives reload. |
| Upload and discovery | A small photo remains after refresh. Two fresh accounts with shared skills can find one another. |
| Connection and chat | Accept a request and send a message from a second browser profile. Confirm live delivery and history after refresh. |
| Board and groups | Create a one-spot post. Apply from the other account and accept. Verify the closed post and shared group chat. |
| AI | Ask a short app question. Confirm a real answer rather than generic fallback text. |
| Stripe sandbox | Check the destination’s delivery status, verified return URL, payment record and user expiry. Never use a real charge as a smoke test. |

## Release an update

A GitHub push updates the repository. This EC2 workflow requires a separate deployment. Plan a brief maintenance window for the API restart.

**On your laptop**, check the branch and staged changes. After review and testing, commit the intended files and push the merged `main` branch. Compare `git rev-parse HEAD` on `main` with `git ls-remote origin refs/heads/main`. If HTTPS asks for a password, use [GitHub CLI browser sign-in](https://cli.github.com/manual/gh_auth_login) with `gh auth login` followed by `gh auth setup-git`. Keep account credentials off the server. A public repository can be cloned there without a personal token.

**On EC2**, follow these steps for a reviewed release.

1. On EC2, run [Inventory](#inventory). Record both the full current Git SHA and the result of `readlink -f /var/www/devconnect/current`. Verify a recent database backup. Stop if there are unexplained local changes.
2. Fetch only a fast-forward update. Review database startup changes, dependencies and new environment variables before installing.

```bash
cd ~/DevConnect
git status --short
git fetch origin main
git log --oneline HEAD..origin/main
git diff --stat HEAD..origin/main
git switch main
git pull --ff-only origin main
```

3. Build the UI first, leaving the previous static release in service.

```bash
cd ~/DevConnect/frontend
npm ci && VITE_BACKEND_URL=/api npm run build
```

4. For backend changes, update private configuration if needed. Start the new backend before sending it traffic from new clients. If the API contract is incompatible, use maintenance mode or a parallel deployment.

```bash
cd ~/DevConnect/backend
npm ci --omit=dev && pm2 restart devconnect-backend --update-env
pm2 logs devconnect-backend --lines 30 --nostream
curl -i http://127.0.0.1:7777/profile/view
```

5. After confirming API health, repeat the **publish block** in step 5 and [verify the release](#verify-a-release). Record the deployed SHA and timestamp. Reload Nginx only if its configuration changed. A documentation-only commit needs no app restart.

## Rollback

For a frontend-only incident, point `current` back to the recorded, previously verified directory. Replace the example path first.

```bash
(
  set -eu
  base=/var/www/devconnect
  previous="$base/releases/REPLACE_WITH_PREVIOUS_DIRECTORY"
  test -s "$previous/index.html"
  sudo ln -s "$previous" "$base/rollback.next"
  sudo mv -Tf "$base/rollback.next" "$base/current"
)
```

For an API regression, check that the previous version can read the current database and environment. With a clean checkout, substitute the previously recorded commit.

```bash
cd ~/DevConnect
git switch --detach PREVIOUS_COMMIT_SHA
cd backend
npm ci --omit=dev && pm2 restart devconnect-backend --update-env
pm2 logs devconnect-backend --lines 30 --nostream
```

Detached HEAD runs a specific snapshot without moving `main`. Return to `git switch main` only when ready to deploy a corrected release. Recheck the public URL, chat and payment state. **Code rollback does not undo database writes, deleted images or Stripe transactions.** Recover data separately from a verified backup with a reconciliation plan.

## Troubleshooting

| Symptom | Check in this order |
| --- | --- |
| SSH timeout | Correct host, instance running, current source IP allowed on port 22, public route and matching key. |
| `nvm` or `pm2` missing | Check `whoami`, source NVM, select the intended Node version. Global packages belong to that user and Node installation. |
| Build stops with “Killed” | Review memory and disk with `free -h` and `df -h`. Build on a larger host or in CI if necessary. |
| Nginx welcome page or deep-link 404 | Check DNS, matching `server_name`, enabled site, document root, permissions and `try_files`. |
| 502 Bad Gateway | Compare direct and proxied profile checks. Inspect PM2 logs, MongoDB access and port 7777. |
| 413 on upload | Compare proxy body size and the 5 MiB application limit. |
| 401 after login | Verify the cookie, HTTPS origin, token expiry and JWT signing key. Sign in again after key rotation. |
| Chat connects locally only | Check browser network requests under `/api/socket.io/`, proxy path rewrite, upgrade headers and exact `FRONTEND_URL`. |
| Stripe redirects to localhost | Fix backend `FRONTEND_URL`, restart PM2 and check existing status in Memberships. A failed redirect does not establish payment failure. |
| Payment completed but badge missing | Check webhook delivery and endpoint secret, then [payment reconciliation](backend/README.md#payments). Avoid duplicate charges. |
| AI returns generic fallback | Check server logs for the provider status, model availability and key configuration. A successful HTTP response can still contain fallback text. |
| Profile fails for older accounts | Inspect the `emailId` versus `emailID` mismatch in the [backend guide](backend/README.md#troubleshooting). |

These read-only commands help isolate a failure on EC2.

```bash
pm2 status
pm2 logs devconnect-backend --lines 60 --nostream
sudo systemctl status nginx --no-pager
sudo nginx -t
sudo tail -n 40 /var/log/nginx/error.log
sudo ss -ltnp | grep -E ':(80|443|7777) '
sudo certbot certificates
```

Redact secrets and private data before sharing logs. Periodically check billing, certificate renewal, disk usage, dependency support, database restores and S3 recovery. Keep the last verified release and a record of any migration. Test startup after an intentional reboot during maintenance.

## Glossary

| Term | Meaning in this deployment |
| --- | --- |
| EC2, AMI, EBS | The virtual machine, its starting OS image and its attached persistent disk |
| Security group, CIDR | AWS traffic rules and the notation for permitted networks. A single IPv4 address uses `/32`. |
| DNS, A record, Elastic IP | Name lookup, a hostname-to-IPv4 entry and an AWS address you can keep when replacing a server |
| SSH, key pair | Encrypted remote shell and the private/public keys used to prove identity |
| NVM, npm, lockfile | Node version selector, package manager and exact dependency snapshot |
| Nginx, reverse proxy | A public server that serves files and forwards selected requests to an internal service |
| TLS, HTTPS, Certbot | Transport encryption, HTTP over TLS and a tool for obtaining and renewing certificates |
| PM2, systemd | Application process manager and Ubuntu’s service manager that starts it after reboot |
| S3, IAM, Atlas | Object storage, AWS access permissions and managed MongoDB |
| CORS, JWT, cookie | Browser origin policy, signed identity token and the browser mechanism that sends the token |
| WebSocket, webhook | A two-way live connection for chat versus a server-to-server HTTP notification, such as a Stripe event |
| SHA, release, rollback | A Git commit identifier, a deployed snapshot and restoration of a known working snapshot |

[Frontend architecture](frontend/README.md) · [Backend contracts](backend/README.md) · [Repository](https://github.com/RiteshGite/DevConnect)
