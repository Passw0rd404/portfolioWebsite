---
title: "442 Commits Later: I Turned a Research Benchmark into a GitOps Platform on AWS"
date: "2026-12-01"
summary: "How I took Train Ticket, a 40-plus-microservice research benchmark, and built a GitOps-managed AWS platform around EKS, Terraform, signed images, canary releases, and Grafana Cloud."
cover: "/images/blog/train-ticket-aws/train-ticket-aws.png"
tags: ["AWS", "Kubernetes", "EKS", "Terraform", "GitOps", "Observability"]
published: true
---

I counted my commits after finishing this project. There are 442, and a surprising number start with the word `fix`.

`fix terraform destroy`. `fix kyverno`. `fix grafana`. `fix rollout plugin`.

I'm not embarrassed by that list. It's the real story of this project, and it's why I learned so much from it. This post covers what I built, what broke, and what I'd change before calling it production-ready.

## The app that wasn't mine

I didn't write the application. Train Ticket is a train-booking system made of more than 40 microservices written in Java, Python, Go, and Node.js. The CodeWisdom team at Fudan University created it as a research benchmark for studying distributed systems, including tracing, debugging, and fault injection. The research behind it received the inaugural 2018 IEEE Transactions on Software Engineering Best Paper Award.

My goal was different: take a research benchmark and run it more like a real product—with infrastructure as code, automated deployments, safer releases, and useful monitoring on AWS.

Running it was harder than I expected. My own 32 GB machine ran out of memory trying to start the application locally. That was a useful early signal: this project needed a platform, not just a collection of manifests.

![Train Ticket platform architecture showing Cloudflare, the EKS cluster and namespaces, AWS data services, secrets, and Grafana Cloud](/images/blog/train-ticket-aws/platform-architecture.png)

## Step 1: Everything is code, and only one thing is manual

The only manual step is a one-time Terraform run from my laptop. It creates the GitHub OIDC trust, a Terraform role, and the state bucket. After that, GitHub Actions builds and manages the rest without long-lived AWS keys stored in GitHub. Workflows receive short-lived credentials, and only workflows from `main` can assume the role.

Terraform creates the platform:

- **Network:** a VPC across three Availability Zones, with one regional NAT gateway to keep costs down.
- **Compute:** EKS 1.35 with three fixed nodes; Karpenter adds capacity when the cluster needs it.
- **Data:** multi-AZ RDS for MySQL and Amazon MQ for RabbitMQ.
- **Edge:** a Cloudflare Tunnel and a Cloudflare Pages site for the frontend.
- **Monitoring:** Grafana Cloud resources and CloudWatch alarms.
- **GitOps:** the EKS-managed Argo CD integration, with the cluster registered automatically.

Before every plan and apply, the pipeline runs `fmt`, `validate`, TFLint, and Checkov. The destroy workflow requires me to type `destroy-dev`, making it harder to remove the environment by accident.

## Step 2: One chart for 40 services

With more than 40 services, I didn't want to maintain 40 separate charts. I wrote one shared library chart, `tt-common`. Each service has a `values.yaml` of about 30 lines describing its name, port, namespace, required secrets, allowed callers, and public route.

From that small configuration, the chart generates the Rollout, two Services, route, NetworkPolicy, non-root security context with Linux capabilities dropped, and the secrets and OpenTelemetry settings.

An Argo CD ApplicationSet finds every `ts-*/values.yaml` and creates one application per service. Adding a folder adds a service; removing the folder removes it.

![Git-to-pod release pipeline showing image build, scanning, SBOM, signing, Argo CD, Kyverno verification, and canary traffic steps](/images/blog/train-ticket-aws/gitops-release-pipeline.png)

## Step 3: A release should earn its traffic

Every image is signed. Kyverno refuses to start a GHCR image unless it was signed by my `build-push` workflow on `main`. An image from a fork, another branch, or an unrelated publisher is rejected.

Releases use canaries. A new version first receives 20% of traffic and waits a minute. A health check queries the 5xx rate; the rollout proceeds only if that rate stays below 5%. It then moves to 50%, waits another minute, and finally receives all traffic.

The goal is for a release to earn more traffic by staying healthy, rather than sending every user to a new version immediately.

## Step 4: Secrets, without sharing the keys

This is the same three-part pattern I described in my [Kubernetes secrets guide](/blog/kubernetes-secrets): AWS Secrets Manager for storage, External Secrets Operator (ESO) for delivery, and Kubernetes Secrets for application consumption.

The part I like most is how narrowly access is scoped. There are eight secret stores, and each assumes its own AWS role, which can read only its corresponding secret. A namespace can use a store only if it has the matching label. Only the platform project can change those labels, so someone who edits a service cannot grant it access to additional secrets.

The RDS admin password is used by one setup job in its own namespace. No application service receives it.

![Secret access flow from labeled namespaces through matching ClusterSecretStores and scoped IAM roles to individual Secrets Manager entries](/images/blog/train-ticket-aws/secret-access-boundaries.png)

## Step 5: Watching it

Alloy runs in the cluster and sends telemetry to Grafana Cloud:

- **Metrics:** Alloy scrapes nodes, Kubernetes state, MySQL, RabbitMQ, Traefik, Cloudflared, and platform controllers.
- **Traces:** services and Traefik send OpenTelemetry traces; Alloy derives per-service request-rate and latency metrics.
- **Logs:** a DaemonSet collects pod logs and drops noisy health-check lines.
- **Business metrics:** a read-only SQL exporter turns database tables into metrics for users, orders by status, vouchers, and payments.

There are seven Grafana alerts for symptoms such as an ingress outage, a high 5xx rate, or an unreachable database. CloudWatch adds eight alarms for RDS, Amazon MQ, and the NAT gateway. The frontend sends its own telemetry through Grafana Faro.

One practical limit to keep in mind: the free tier allows about 10,000 series. I put an allow-list regex in front of remote write, so one line of configuration controls which metrics are kept.

![Telemetry flow from application, infrastructure, logs, and browser sources through Alloy into Grafana Cloud metrics, logs, traces, and alerts](/images/blog/train-ticket-aws/observability-flow.png)

## Three things that broke

### 1. Forty builds at the same time

Forty parallel Java jobs hit Maven Central and the Trivy database hard enough to trigger HTTP 429 rate-limit errors. I added a job to warm the Maven cache first, retries with a pause, a second Trivy database mirror, and a longer Trivy timeout.

### 2. A destroy that never finished

`terraform destroy` kept failing because Karpenter-created nodes—and network interfaces left behind by those nodes—blocked VPC deletion. The destroy workflow now terminates those nodes first, cleans up detached network interfaces, and only then runs Terraform destroy. If the first attempt fails, it cleans up again and retries.

### 3. Two versions of the same CRDs

Traefik ships an older copy of the Gateway API CRDs, while my own application installs a newer version. Argo CD saw a permanent difference and kept trying to reconcile it. I configured Argo CD to ignore those fields on Traefik's side so the dedicated CRD application owns them.

## What is not production-ready

I want to be honest here, because it's easy to oversell a project like this.

- **No Zero Trust at the edge:** the API hostname is public through the tunnel, and the Terraform configuration has no WAF rules, rate limits, or Cloudflare Access. For production, I'd add Access to administrative paths and rate limiting for the rest.
- **Security scans don't block yet:** Trivy, Semgrep, Gitleaks, and other tools report findings, but most don't fail a build. The application is legacy code on Java 8 and Spring Boot 2.7. I'd enable blocking gates one at a time as the findings are addressed.
- **One database user is shared:** about 25 services share one schema and one application user with broad rights. I'd move to a separate user per service.
- **Important components have single replicas:** Kyverno, External Secrets, Karpenter, and the Alloy collector each run one replica. Kyverno fails closed, so an outage can block new pods.
- **Data protection is limited:** RDS has one-day backups, no deletion protection, and no final snapshot. Amazon MQ is a single instance.
- **Some access is broad:** the Terraform role has `AdministratorAccess`, although it is trusted only from `main`. The EKS API endpoint is public, protected by IAM, and open to every IP address.
- **All services share one JWT key:** any service that can verify tokens could also create them.
- **There is only one environment:** there is no staging environment, and Argo CD follows `main` with automatic sync and pruning.

## What I learned

- **A shared chart is worth the effort.** One library chart for 40 services meant one fix could improve all of them.
- **Limit what can change, not only who can change it.** Splitting Argo CD into two projects was a small change with a big safety benefit.
- **Sign what you build, then verify it where it runs.** Signing in CI means little until the cluster rejects unsigned images.
- **Failures are the curriculum.** The destroy bug taught me more about VPC networking than any course.
- **Watch your limits.** Rate limits, series limits, and timeouts all appeared when I scaled from one service to 40.
- **Rollouts need a verdict.** A canary without an automatic health check is just a slower release.
- **Honest scoping beats a pretty diagram.** Writing the “not production-ready” list taught me what production really means.

## What's next?

Cloudflare Access and a WAF, blocking security gates, a separate database user per service, more replicas for the control plane, and a staging environment are next on my list.

The project repository is on GitHub. Train Ticket itself was created by the CodeWisdom team at Fudan University.
