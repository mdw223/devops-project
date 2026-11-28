
# COFFEE PROJECT

Assumes that you have Docker.

## Architecture

Two containers: `coffee-app` and `coffee-db`.

`coffee-app` runs `app.js`. Express serves the files in `public/` and the JSON routes `GET /coffees`, `POST /order`, and `GET /orders` on `PORT` from `.env`. `public/script.js` calls those routes on the same host, so the page and the API are the same container. `compose.yml` builds that image on your machine. Staging and production pull a GHCR tag instead, described under Deployment.

`coffee-db` is Postgres. The app reaches it with `DATABASE_URL` at hostname `db`. Data is kept in the `postgres_data` volume.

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

`compose.yml` stays the local file (`docker compose up --build`). On a VM, the `deploy` role writes `/opt/coffee/compose.yml` from `ansible/roles/deploy/templates/compose.yml.j2`. That file names the pushed image and has no `build:` key. Compose starts `coffee-app` and Postgres. The image command is `npm start`, which migrates the database and listens. `DATABASE_URL` uses hostname `db`. Postgres is not published on the VM. The app listens on port 3000. `docker compose down` does not pass `-v`, so the `postgres_data` volume stays. Ansible pulls the new image before it stops the old containers. If the pull fails, the containers that are already running stay up.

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

