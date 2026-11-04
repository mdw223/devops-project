
# COFFEE PROJECT

Assumes that you have Docker. `npm` / `node` are only needed to run tests on the host.

## Architecture

Two containers: `coffee-app` and `coffee-db`.

`coffee-app` runs `app.js`. Express serves the files in `public/` and the JSON routes `GET /coffees`, `POST /order`, and `GET /orders` on `PORT` from `.env`. `public/script.js` calls those routes on the same host, so the page and the API are the same container. The commented `image:` name `coffee-api` in `compose.yml` is the registry name for that image.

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

## Tests

```bash
docker compose up -d db
npm install
DATABASE_URL=postgres://coffee:coffee@127.0.0.1:5432/coffee npm test
```

Jest runs on the host. Hostname `db` in `.env` only resolves inside Compose, so the test command above uses `127.0.0.1`.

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

