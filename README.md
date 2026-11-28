
# COFFEE PROJECT

Assumes that you have Docker.

## Repository layout

| Path | Contents |
|------|----------|
| `app.js`, `public/`, `db/`, `scripts/migrate.js` | The Coffee Order app: Express API, front end, Postgres pool and migrations |
| `metrics.js`, `monitoring/prometheus.yml` | Prometheus metrics for the app and the Prometheus scrape config (see Monitoring) |
| `Dockerfile`, `compose.yml`, `compose.test.yml` | App image, local stack, and the throwaway stack `npm test` uses |
| `ansible/` | Playbooks and roles that set up the VMs and deploy the app (see Deployment) |
| `.github/workflows/` | CI and CD pipelines (see Workflows) |
| `test/` | Jest tests (`npm test`) |
| `e2e/`, `playwright.config.js` | Playwright browser tests (`npm run test:e2e`) |
| `postman/`, `.postman/`, `scripts/postman-build.js`, `scripts/newman.sh` | Postman API tests and the scripts that run them with Newman |
| `scripts/test.sh` | Runs Jest against a temporary Postgres container |
| `.githooks/`, `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md` | Commit message hook, issue and PR templates |
| `docs/` | Proposal, status report, final report, and pipeline diagrams (`pipeline-diagram-final.d2` is the current pipeline) |

## Architecture

Four containers: `coffee-app`, `coffee-db`, `coffee-prometheus`, and `coffee-grafana`.

`coffee-app` runs `app.js`. Express serves the files in `public/` and the JSON routes `GET /coffees`, `POST /order`, and `GET /orders` on `PORT` from `.env`. It also serves `GET /metrics` for Prometheus. `public/script.js` calls those routes on the same host, so the page and the API are the same container. `compose.yml` builds that image on your machine. Staging and production pull a GHCR tag instead, described under Deployment.

`coffee-db` is Postgres. The app reaches it with `DATABASE_URL` at hostname `db`. Data is kept in the `postgres_data` volume.

`coffee-prometheus` and `coffee-grafana` are described under Monitoring.

## App

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:3000` when `PORT` is 3000. The app creates the tables and seed coffees on startup. To run that step on its own:

```bash
docker compose exec app npm run migrate
```

## Deployment

Two Ubuntu VMs. The staging VM runs the app and the self-hosted GitHub Actions runner. The production VM runs the app. The inventory has `staging_vm` and `production_vm` only.

A push to `release/**` builds `ghcr.io/<owner>/coffee-delivery-api-staging:<git-sha>` and deploys it to staging. A push to `main` builds `ghcr.io/<owner>/coffee-delivery-api-production:<git-sha>` and deploys it to production. Both workflows run on the runner. The production job SSHes from the staging VM to the production VM.

`compose.yml` stays the local file (`docker compose up --build`). On a VM, the `deploy` role writes `/opt/coffee/compose.yml` from `ansible/roles/deploy/templates/compose.yml.j2`. That file names the pushed image and has no `build:` key. Compose starts `coffee-app`, Postgres, Prometheus, and Grafana. The image command is `npm start`, which migrates the database and listens. `DATABASE_URL` uses hostname `db`. Postgres is not published on the VM. The app listens on port 3000. `docker compose down` does not pass `-v`, so the `postgres_data` volume stays. Ansible pulls the new image before it stops the old containers. If the pull fails, the containers that are already running stay up.

The `docker` role installs Docker Engine, Buildx, and the Compose plugin when `docker version` or `docker compose version` fails, then starts the service. The `deploy` role logs in to ghcr.io, writes `/opt/coffee/compose.yml` and `/opt/coffee/.env`, pulls, replaces the containers, and logs out. The registry username is `github.actor`. The password is the job's `GITHUB_TOKEN`. `POSTGRES_PASSWORD` is the Actions secret of the same name. Postgres user and database default to `coffee`. The playbook reads the token and the password from the job environment.

The runner needs Docker before `docker/login-action` can push an image. From a machine that can SSH to both VMs, once:

```bash
cp ansible/inventory/hosts.yml.example ansible/inventory/hosts.yml
# staging_vm: the staging VM address
# production_vm: the production VM address
cd ansible
ansible-playbook playbooks/bootstrap.yml -i inventory/hosts.yml
```

`deploy.yml` puts `target_env` in `hosts`, so a syntax check has to pass that variable. From `ansible/`:

```bash
ansible-playbook playbooks/bootstrap.yml playbooks/deploy.yml --syntax-check -e target_env=staging
```

`hosts.yml` is gitignored. The SSH user is `ubuntu`, with passwordless sudo. `all.vars` sets `ansible_ssh_private_key_file` to `~/.ssh/aws-key.pem` and passes `-o IdentitiesOnly=yes`, so Ansible offers that key only.

GitHub Actions secrets:

| Secret | Value |
|--------|--------|
| `AWS_SSH_KEY` | Private key that can SSH to both VMs as `ubuntu` |
| `STAGING_HOST` | `127.0.0.1`. The staging job SSHes from the staging VM to itself. The public IP is usually not reachable from inside the VM. |
| `PRODUCTION_HOST` | Address of the production VM, reachable from staging on port 22 |
| `POSTGRES_PASSWORD` | Password written to `/opt/coffee/.env` on each deploy |
| `DISCORD_DEPLOY_WEBHOOK_URL` | Discord webhook that receives the result of each staging and production deploy |

GitHub Actions variables (Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
|----------|-------|
| `STAGING_BASE_URL` | URL the tests call for staging, e.g. `http://<staging-public-ip>:3000` |
| `PRODUCTION_BASE_URL` | URL the tests call for production, e.g. `http://<production-public-ip>:3000` |

A deploy fails before it touches the VM if its base URL variable is empty.

### Tests, rollback, and notification on each deploy

After Ansible starts the new containers, the deploy job runs the Postman collections against the base URL with Newman. Before deploying, it runs `ansible/playbooks/current-image.yml`, which records the image `coffee-app` was running. If Newman fails, the job runs `deploy.yml` again with that recorded image, so the previous version is back up. The Postgres volume is not touched. On the first deploy there is no previous image, so the failed deploy stays in place.

When the deploy job passes, Playwright runs against the same site. A Playwright failure fails the workflow but does not roll back.

A final job posts the result of the compile, image build, and deploy jobs to Discord through `DISCORD_DEPLOY_WEBHOOK_URL`, with the commit and a link to the run. It runs whether the deploy passed or failed.

Put the matching public key in `/home/ubuntu/.ssh/authorized_keys` on both VMs. The staging security group must allow outbound SSH to production on port 22. Each VM's security group must allow inbound TCP 3000, from your IP or from `0.0.0.0/0` if the site is public.

Open staging at `http://<staging-public-ip>:3000` and production at `http://<production-public-ip>:3000`. That address is the instance's Public IPv4 address in the EC2 console. `STAGING_HOST` stays `127.0.0.1` because the runner SSHes to itself. A request that hangs means the security group is dropping port 3000. Connection refused means the port is open and `coffee-app` is not listening: on the VM, `curl http://127.0.0.1:3000` and `docker ps`.

## Tests

```bash
npm test
```

That starts a temporary Postgres container, runs Jest in a container on the same Docker network, and removes both when the run finishes. The suite uses that database, not `coffee-db`.

Playwright opens the site in Chromium. Start the app first (`docker compose up`), then:

```bash
npx playwright install chromium
npm run test:e2e
npm run test:e2e:ui
```

`npm run test:e2e` is headless. `npm run test:e2e:ui` opens the Playwright UI and runs the same files. Both use `BASE_URL`, which defaults to `http://127.0.0.1:3000`. Clicking Order places a real order on that site.

```bash
BASE_URL=http://127.0.0.1:3000 npm run test:e2e
```

The API tests live in `postman/collections/` in Postman's YAML format, which is the copy to edit. Newman only runs Collection v2.1 JSON, so `npm run postman:build` converts the YAML into `build/postman/` (gitignored). `scripts/newman.sh` runs every built collection against one URL. The second argument is a label for the log:

```bash
npm run postman:build
bash scripts/newman.sh http://127.0.0.1:3000 local
```

Making an order through these tests also writes a real order to that site.

## Workflows

Everything in `.github/workflows/` runs on the self-hosted runner on the staging VM.

| File | Trigger | What it does |
|------|---------|--------------|
| `ci.yml` | PR into `dev`, `main`, or `release/**` | ESLint (`npm run lint`) and a Gitleaks secret scan |
| `commit-lint.yml` | PR into `dev`, `main`, or `release/**` | Fails if a commit message does not match `type: #issue description` |
| `staging.yml` | Push to `release/**` | Calls `deploy.yml` with `target_env: staging`, then `playwright.yml` against staging |
| `production.yml` | Push to `main` | Calls `deploy.yml` with `target_env: production`, then `playwright.yml` against `PRODUCTION_BASE_URL` |
| `deploy.yml` | Called by `staging.yml` and `production.yml` | `npm run build`, build and push the GHCR image, Ansible deploy, Newman, rollback on failure, Discord notification |
| `playwright.yml` | Called by other workflows | Installs Chromium and runs `npx playwright test` against the `base_url` input |
| `api-tests.yml` | Hourly, or manual | Newman against `STAGING_BASE_URL`, or the `base_url` input. Does not roll back |
| `playwright-tests.yml` | Hourly, or manual | Playwright against staging, or production or a `base_url` chosen in the manual run |

The proposal's pipeline diagram is `docs/pipeline-diagram.d2`. The pipeline as built is `docs/pipeline-diagram-final.d2`. Render either with `d2 <file>.d2 <file>.svg`.

## Monitoring

`metrics.js` registers Node.js process metrics (memory, CPU, event loop) and a `coffee_http_requests_total` counter labeled by method, route, and status code. `app.js` counts every request except `/metrics` and serves the metrics at `GET /metrics`.

`monitoring/prometheus.yml` tells Prometheus to scrape `app:3000` every 15 seconds. Grafana reads from Prometheus. Its dashboards show request volume, error responses, and resource use, and its alert rules send a message to Discord when a threshold is crossed. Grafana keeps dashboards and alert rules in the `grafana_data` volume, so they survive redeploys.

Locally, `docker compose up` starts both. Prometheus is at `http://localhost:9090` and Grafana at `http://localhost:3001`.

On the VMs, the `deploy` role copies `monitoring/prometheus.yml` to `/opt/coffee/monitoring/` and the compose template runs both containers. They listen only on `127.0.0.1` (Prometheus on 9090, Grafana on 3001), so reach them through an SSH tunnel:

```bash
ssh -i ~/.ssh/aws-key.pem -L 3001:127.0.0.1:3001 -L 9090:127.0.0.1:9090 ubuntu@<vm-public-ip>
```

Then open `http://localhost:3001` and `http://localhost:9090`.

## Git branches

| Branch | Role |
|--------|------|
| `main` | Stable; only receives merges from `release/*` |
| `dev` | Integration branch; receives feature PRs |
| `feature/<issue#>-short-name` | Branched from `dev`, e.g. `git checkout -b feature/12-login-form dev` |
| `release/x.y` | Branched from `dev` when features are done; bug fixes only, then PR into `main` and tag `v1.0.0` |

Create one issue per feature, assign it right away (`gh issue create --title "Login form" --assignee @me`, or assign teammates in the sidebar), and add it to a milestone or a GitHub Project board.

## Git workflow process / hygiene

1. Everyone must contribute substantially as shown in the GitHub commit log
2. Submissions with a few large commits will be heavily penalized (use incremental commits)
3. Create Issues for all added features
4. Assign Issues to Team Members
5. Use branch-based development (feature branches from `dev`)
6. Use PRs to merge changes
7. Use a release branch

Use consistent commit messages like `feat: #12 add login form`.

```bash
git checkout -b release/1.0 dev
# bug fixes only, via PR into release/1.0
# then open PR release/1.0 → main, merge, and tag:
git tag -a v1.0.0 -m "Release 1.0.0" && git push origin v1.0.0
# finally merge release/1.0 back into dev so fixes aren't lost
```

Enable local commit-message hooks (also set automatically via `npm install` / `prepare`):

```bash
git config core.hooksPath .githooks
```

