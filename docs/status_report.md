# Status Report

## Statement on Progress

As shown in our deployment pipeline figure, a change moves from a feature branch to `dev`, then `release`, then `main`.

On the `dev` column, lint runs in GitHub Actions. The Jest suite runs locally and is not in that workflow yet. The Discord pass/fail step is still ahead.

On the `release` column, we build the image, push it, and Ansible deploys it to the staging VM. The coffee app is reachable there. Playwright, Postman, the Discord step, auto-rollback, and the manual approval gate are still ahead.

On the `main` column, the production workflow is written. Production is not deployed, so the smoke tests, Discord step, and auto-rollback on that column have not run. Prometheus, Grafana, and the Discord runtime alerts are still ahead.

## Link(s) to Commits

**Malik Wensman** — complex staging / test environment

https://github.com/mdwensma_ncstate/devops_project/commit/fbd19a81cd7471cd24468af92dc6fe687d790304

This commit adds the deploy job on the production workflow. The self-hosted runner installs Ansible, writes an inventory, and runs the deploy playbook against the VM. The same commit adds the bootstrap playbook that installs Docker on the VMs. Playwright, Postman, and auto-rollback are the rest of this area.

**Shuiab Jimcale** — runtime monitoring

https://github.com/mdwensma_ncstate/devops_project/commit/750ad2e3cb84ae09c7ef1cab3f54c3875041fdaf

This commit adds the staging and production workflows that build the app image and publish it to GHCR. Prometheus, Grafana, and the Discord runtime alerts are still ahead for this area.

## Blockers

No blockers.

## Project Modifications

We publish images to GHCR. The proposal and the figure name Docker Hub.

Dev checks run on the self-hosted runner. The figure shows a GitHub-hosted runner on the `dev` column.

The runner sits on the staging VM, and the production job SSHes from there. The figure shows a self-hosted runner on the production EC2.
