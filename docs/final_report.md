# DevOps Project: Final Report

**Team:** Malik Wensman (mdwensma) · Shuiab Jimcale (sajimcal)

**Date:** November 28, 2026

**Repository:** [https://github.com/mdwensma_ncstate/devops_project](https://github.com/mdwensma_ncstate/devops_project)

## Summary of Project

We built a CI/CD pipeline for the provided Coffee Order web app, a Node.js REST API backed by Postgres with a small front end. Code moves from a `feature/*` branch to `dev`, then to a `release/*` branch, then to `main`. Pull requests into any of those branches run ESLint, a Gitleaks secret scan, and a commit message check. A push to a `release/*` branch deploys to a staging EC2 VM, and a push to `main` deploys to a production EC2 VM.

Both deploys run on a self-hosted GitHub Actions runner on the staging VM and use the same reusable workflow. It builds the app, builds a Docker image tagged with the commit SHA, and pushes it to the GitHub Container Registry (GHCR). Ansible then writes the Compose file to the target VM, pulls the new image, stops the old containers, and starts the new ones (Big Flip). Postman tests run through Newman against the live API. If they fail, Ansible deploys the previous image again. Playwright then runs end-to-end tests in a browser against the deployed site. Each deploy posts its result to Discord. Promotion from staging to production waits on a manual approval gate (an approved PR). Newman and Playwright also run on an hourly schedule.

For runtime monitoring, the app exposes Prometheus metrics. Ansible deploys Prometheus and Grafana containers next to the app on each VM. Grafana shows dashboards for the app and sends alerts to Discord when a threshold is crossed.

Compared with the proposal, we publish images to GHCR instead of Docker Hub. The one self-hosted runner lives on the staging VM and reaches production over SSH, so production has no runner of its own. Pull request checks run on that same runner instead of a GitHub-hosted one.

![Final pipeline](pipeline-diagram-final.png)

## Area(s) of Depth



### Complex Staging / Test Environment, owned by Malik Wensman

I built the staging environment and the tests that decide whether a deploy stays. Ansible configures both VMs. A bootstrap playbook installs Docker, and the deploy role writes the Compose and env files from templates, logs in to GHCR, pulls the image, and does the Big Flip. Secrets come from GitHub Secrets through the runner environment and are never written to logs. The deploy job writes its own SSH key and inventory at run time, so the same playbook deploys to staging (on the runner's own host) or to production (over SSH).

I wrote the Postman collection for the REST API in Postman's YAML format, plus a script that converts it to the JSON that Newman runs. Newman runs after every deploy and fails the job on any failed assertion. I wrote the Playwright suite, which opens the site in Chromium, checks the coffee list, and places an order. It runs against staging after a `release/*` deploy and against production after a `main` deploy.

For auto-rollback, the deploy job records which image is running on the VM before it changes anything. If the Newman tests fail, Ansible deploys that recorded image again and leaves the Postgres data in place. I also moved the staging and production pipelines into one reusable workflow, so both environments run the same steps.

### Robust Runtime Monitoring, owned by Shuiab Jimcale

I added runtime monitoring to the app and to the deploy. The app uses `prom-client` to expose a `/metrics` endpoint with Node.js process metrics (memory, CPU, event loop) and a request counter labeled by method, route, and status code. That counter is what error rates are calculated from. Prometheus scrapes the app every 15 seconds.

I added Prometheus and Grafana to the Ansible deploy role. Ansible copies the Prometheus config to each VM, and the Compose template runs both as containers next to the app, with their data on volumes so it survives redeploys. Both listen only on localhost. Grafana dashboards show request volume, error responses, and resource use, and Grafana alert rules send a message to Discord when a threshold is crossed.

I also added the Discord deployment notification. It runs after every staging and production deploy, pass or fail. It reports the result of the compile, image build, and deploy jobs, with the commit and a link to the run logs. Earlier in the project I wrote the staging and production workflows that build the image and publish it to GHCR.

## Link(s) to Commits



### Malik Wensman

- [https://github.com/mdwensma_ncstate/devops_project/commit/fbd19a81cd7471cd24468af92dc6fe687d790304](https://github.com/mdwensma_ncstate/devops_project/commit/fbd19a81cd7471cd24468af92dc6fe687d790304)
The deploy job installs Ansible on the runner, writes an inventory, and runs the deploy playbook against the VM.
- [https://github.com/mdwensma_ncstate/devops_project/commit/1e0adccadcbf9ee91ad4807adc1ff398cbab0cee](https://github.com/mdwensma_ncstate/devops_project/commit/1e0adccadcbf9ee91ad4807adc1ff398cbab0cee)
The first Postman API tests for the REST endpoints.
- [https://github.com/mdwensma_ncstate/devops_project/commit/6be70be48d0ee50fbb5cb6f001dffd7ba5bde897](https://github.com/mdwensma_ncstate/devops_project/commit/6be70be48d0ee50fbb5cb6f001dffd7ba5bde897)
Playwright runs against staging and production after each deploy.
- [https://github.com/mdwensma_ncstate/devops_project/commit/be77095cd8049bfe8ad15ab6ecc3a1288af65669](https://github.com/mdwensma_ncstate/devops_project/commit/be77095cd8049bfe8ad15ab6ecc3a1288af65669)
Staging and production now call one reusable deploy workflow.
- [https://github.com/mdwensma_ncstate/devops_project/commit/7706052739cb484c7a6396fc7c3a9b16fc18cc4c](https://github.com/mdwensma_ncstate/devops_project/commit/7706052739cb484c7a6396fc7c3a9b16fc18cc4c)
Auto-rollback: the job records the running image and deploys it again if the API tests fail.



### Shuiab Jimcale

- [https://github.com/mdwensma_ncstate/devops_project/commit/34a47a59eb5c2cd5ec099eb18234248de24b3fa7](https://github.com/mdwensma_ncstate/devops_project/commit/34a47a59eb5c2cd5ec099eb18234248de24b3fa7)
Adds the `/metrics` endpoint, the request counter, and Prometheus and Grafana to the local Compose setup.
- [https://github.com/mdwensma_ncstate/devops_project/commit/b41677bd0db2ef62d3502d970941ebd2798c44f2](https://github.com/mdwensma_ncstate/devops_project/commit/b41677bd0db2ef62d3502d970941ebd2798c44f2)
Adds Prometheus and Grafana to the Ansible deploy, so they run on the VMs.
- [https://github.com/mdwensma_ncstate/devops_project/commit/8f4d7f58453cf60ddc1c74d641b0c3cbce3e1bd8](https://github.com/mdwensma_ncstate/devops_project/commit/8f4d7f58453cf60ddc1c74d641b0c3cbce3e1bd8)
Adds the Discord notification after each staging and production deploy.
- [https://github.com/mdwensma_ncstate/devops_project/commit/750ad2e3cb84ae09c7ef1cab3f54c3875041fdaf](https://github.com/mdwensma_ncstate/devops_project/commit/750ad2e3cb84ae09c7ef1cab3f54c3875041fdaf)
The staging and production workflows that build the image and publish it to GHCR.

