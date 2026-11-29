---
title: "My First Kubernetes Cluster: Mastodon, Full Observability, and a Read-Only AI"
date: "2026-11-29"
summary: "I built a GitOps-managed Mastodon platform on Kubernetes, connected metrics, logs, and traces, and added a read-only AI assistant. Here's what broke, what I learned, and what I'd change before calling it production."
cover: "/images/blog/first-kubernetes-cluster/first-kubernetes-cluster.png"
tags: ["Kubernetes", "Mastodon", "Observability", "GitOps", "AI", "DevOps"]
published: true
---

My first real incident on my Kubernetes cluster wasn't Mastodon. It was my monitoring system.

I left the cluster idle for a few days. When I came back, Mimir, Loki, and Tempo were all crash-looping. The cause was small and silly: the Cloudflare R2 token they shared had expired. Nothing warned me, because the system that should have warned me was the system that was broken.

That moment shaped the whole project. This is the story of how I built a Mastodon platform on Kubernetes, why I became obsessed with observing it, and what I would change before calling it production-ready.

## Why Mastodon?

This was my first Kubernetes cluster, and I didn't want to stop at a hello-world app. Mastodon has enough moving parts to make the platform work meaningful: a database, two kinds of Redis, a search engine, background workers, and object storage.

I set myself a goal: don't just run it; understand it. I wanted to know when it was slow, when it was broken, and why. That made this a monitoring project first. Security and AI came later.

![Overview of the Kubernetes cluster, its namespaces, Mastodon services, Cloudflare, R2, and telemetry flow](/images/blog/first-kubernetes-cluster/cluster-architecture.png)

## Nothing is deployed by hand

I never ran `kubectl apply` to deploy the applications. The platform is managed with GitOps: I push to Git, and Argo CD updates the cluster.

One command, `task bootstrap`, installs Argo CD and gives it a single root application. That root points to a folder, and every application definition in that folder becomes an app. This pattern is called **app-of-apps**.

The hard part was ordering. A database operator has to exist before its database, and secrets have to exist before the apps that read them. Argo CD sync waves provide that ordering: each wave is a number that says what should go first and what should wait.

I also configured Argo CD to wait until each wave was healthy, not merely applied. That small detail helped make a 30-plus-app installation work reliably. I set `prune: false` on databases so Argo CD cannot accidentally delete them during pruning.

![GitOps installation flow from a Git push through Argo CD sync waves, with health checks between stages](/images/blog/first-kubernetes-cluster/gitops-install-order.png)

## No open ports at all

The cluster has no public IP and no `LoadBalancer`. A Cloudflare Tunnel opens an outbound connection to Cloudflare; visitors come back through that connection to Traefik and then Mastodon. Nothing in the cluster directly listens for incoming internet connections.

Behind that entry point, I made a few deliberate choices:

- **PostgreSQL** runs as two instances on different nodes, with a connection pooler in front.
- **Redis is split into two clusters.** One holds job queues and doesn't discard data; the other is a disposable cache. A full cache can't consume the capacity needed by background jobs.
- **Cloudflare R2** stores Mastodon's media as well as monitoring data.

## The fun part: watching everything

This is where I spent most of my time. I wanted metrics, logs, and traces, and I wanted them connected.

- Metrics flow through Alloy into Mimir.
- Alloy collects logs from every node and sends them to Loki. Along the way, I extract the log level and `trace_id`.
- Mastodon and Traefik send traces to Tempo.
- Grafana sits on top of all three.

The value is in the connections. From a log line with a `trace_id`, one click takes me to the full trace. From a trace, one click takes me back to its logs. That turns “something is slow” into “this exact request was slow, and here's why.”

I also added synthetic checks that exercise the home page, API, and streaming endpoint like a real user would. Custom PostgreSQL queries let Grafana show business numbers—signups, active users, posts per day, and open reports—alongside CPU graphs. A dashboard showing that signups dropped to zero tells me more than one that only says CPU is at 40%.

![Observability data flow through Alloy, Mimir, Loki, Tempo, and Grafana, alongside a metric-to-log-to-trace investigation](/images/blog/first-kubernetes-cluster/observability-troubleshooting.png)

## Alerts—and watching the watcher

After the expired-token incident, I added alerts for the monitoring system itself:

- Mimir can't be queried.
- Loki can't be queried.
- Logs are being dropped.
- Object storage is returning errors.

That last alert is exactly how an expired R2 token starts to show itself.

I also added a dead-man's switch: a heartbeat alert continually pings an external service. If Grafana itself goes down, the pings stop and I receive an alert.

I wrote the 37 alerts with a Python script instead of maintaining 1,800 lines of YAML by hand. I edit the script, run it, and generate the configuration. Critical alerts go to one Discord channel and warnings to another. I try to alert on symptoms—like the site not responding—instead of raw CPU usage, which can create noise without explaining user impact.

## The AI assistant: safe by design

For fun, I added Hermes, a small AI assistant that can answer questions such as “Why is Sidekiq slow?” It has exactly two tools, exposed through MCP:

- One reads Grafana data: metrics, logs, traces, and alerts.
- One reads Kubernetes data: pods, events, and deployments.

I didn't want a chatbot that could break my cluster, so I made it read-only in layers:

- Its built-in tools are disabled: no terminal, files, or web access.
- Its Grafana token is Viewer-only, with write and admin tools disabled. Queries are limited to short time windows and a small number of log lines.
- Its Kubernetes role can only `get`, `list`, and `watch`. Secrets are explicitly blocked.
- Both tool servers run as non-root with read-only filesystems.
- The system prompt tells the assistant not to invent data.

The lesson is that the prompt is the weakest wall. The real safety comes from the first four controls. A prompt is a polite request; permissions are walls.

![Read-only Hermes architecture with separate Grafana and Kubernetes MCP paths, showing the access restrictions on each](/images/blog/first-kubernetes-cluster/ai-sandbox.png)

## What I would change before calling this production

I want to be honest here, because a project like this is easy to oversell.

1. **Put Cloudflare Zero Trust in front of Grafana and the AI dashboard.** Right now, they are reachable from the internet and protected by their own login pages. For production, I would add Cloudflare Access with SSO and MFA so people have to authenticate before they can even see those login pages. Admin tools should never be exposed without that extra access layer.
2. **Don't send cluster data to someone else's LLM without considering the exposure.** Hermes calls a hosted model, so tool results—log lines, pod names, and configuration—leave my cluster. Logs can contain email addresses, IPs, and tokens. In production, I would run a model inside my own network or use a private endpoint with a strict data agreement, and redact sensitive data first. There is also prompt-injection risk: someone may be able to influence a log line with text such as “ignore your instructions.” Read-only access limits the impact, but it doesn't eliminate the risk.
3. **Close the remaining operational gaps:**
   - Add NetworkPolicies; currently, pods can communicate freely with one another.
   - Enable and test the database backups that are configured but currently switched off.
   - Add replicas where appropriate; many components currently run as a single replica.
   - Set CPU and memory limits for Mastodon.
   - Create a separate staging environment instead of relying on one cluster.

## What I learned

- **Kubernetes is mostly about order.** Nearly every problem was “X started before Y was ready.”
- **Monitor the monitors.** The expired token taught me that faster than any tutorial.
- **Connected signals beat more signals.** Metrics, logs, and traces are most powerful when I can jump between them.
- **Generate the boring configuration.** One Python file beat 1,800 lines of YAML.
- **AI needs walls, not good manners.**
- **GitOps feels annoying at first.** It undoes manual changes, and then it becomes the thing I trust most.

## What's next?

The next steps are Zero Trust access, NetworkPolicies, tested backups, a self-hosted model, and resource limits for everything.

If you're starting your own first cluster, my advice is simple: pick an application with real moving parts, and watch it like it's production. You'll learn more from the first thing that breaks than from a hundred tutorials.

The full repository is on GitHub, and `SETUP.md` explains how to deploy your own copy.
