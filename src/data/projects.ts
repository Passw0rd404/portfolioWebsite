export type Category = "devops" | "cloud" | "kubernetes" | "ai";

export interface Project {
  id: string;
  title: string;
  description: string;
  longDescription: string;
  technologies: string[];
  features: string[];
  image: string;
  demoUrl?: string;
  githubUrl?: string;
  category: Category[];
}

export const projects: Project[] = [
  {
    id: "mastodon-k8s",
    title: "Mastodon on Kubernetes: Observability & Read-Only AI",
    description: "My first Kubernetes cluster: a GitOps-managed Mastodon platform with connected metrics, logs, traces, and a read-only AI assistant.",
    longDescription: "A Mastodon platform built as my first Kubernetes cluster, deployed through Argo CD and exposed through a Cloudflare Tunnel. The project combines a self-hosted data layer, an LGTM observability stack, alerting for the monitoring systems themselves, and a read-only Hermes assistant connected through MCP.",
    technologies: ["Kubernetes", "Mastodon", "GitOps", "Observability", "Argo CD", "MCP", "AI"],
    features: [
      "GitOps app-of-apps deployment with ordered sync waves and health checks",
      "Cloudflare Tunnel ingress, with no public cluster IP or LoadBalancer",
      "Self-hosted PostgreSQL, separate Redis clusters for queues and cache, and Elasticsearch",
      "Connected metrics, logs, and traces with Alloy, Mimir, Loki, Tempo, and Grafana",
      "Synthetic checks, application-level dashboards, and alerts that monitor the observability stack",
      "Read-only Hermes AI assistant with separate Grafana and Kubernetes MCP tools"
    ],
    image: "/images/projects/first-kubernetes-cluster.png",
    githubUrl: "https://github.com/Passw0rd404/mastodon-SRE",
    category: ["kubernetes", "devops"]
  },
  {
    id: "train-ticket-aws",
    title: "Train Ticket on AWS: GitOps, Signed Releases & Canary Rollouts",
    description: "A 40+ microservice research benchmark run like a real product on EKS: Terraform-built infrastructure, signed images, and releases that have to earn their traffic.",
    longDescription: "I turned the Train Ticket research benchmark into a GitOps-first AWS platform. Terraform provisions EKS and its supporting services; managed Argo CD deploys the applications, while signed images, Kyverno policies, Argo Rollouts, and Grafana Cloud help secure and observe releases.",
    technologies: ["AWS", "EKS", "Terraform", "GitOps", "Argo CD", "Kyverno", "Observability"],
    features: [
      "Terraform and GitHub OIDC pipeline builds the VPC, EKS, RDS, and Amazon MQ, with no stored AWS keys",
      "Cosign-signed images verified by Kyverno, then Argo Rollouts canaries gated on the 5xx error rate",
      "One shared Helm chart and an Argo CD ApplicationSet deploy every service from a ~30-line values file",
      "External Secrets with a scoped IAM role per secret type, unlocked by namespace labels"
    ],
    image: "/images/blog/train-ticket-aws/train-ticket-aws.png",
    githubUrl: "https://github.com/Passw0rd404/train-ticket-aws",
    category: ["cloud", "kubernetes", "devops"]
  },
  {
    id: "mern-aws",
    title: "MERN E-Commerce — AWS 3-Tier Architecture",
    description: "Production-grade AWS deployment with CloudFront, NLB, and Auto Scaling, built as code and monitored through Grafana Cloud.",
    longDescription: "A full-stack MERN app on a 3-tier AWS architecture with separate frontend and backend pipelines, infrastructure as code, private-network observability, and security scanning built into CI.",
    technologies: ["Cloud", "IaC", "CI/CD", "Observability", "Security Scanning"],
    features: [
      "CloudFront → NLB → EC2 Auto Scaling Group in a private subnet, with ElastiCache and MongoDB Atlas via PrivateLink",
      "Frontend via S3 + CloudFront invalidation, backend deployed in-place one instance at a time with CodeDeploy",
      "Grafana Cloud over AWS PrivateLink, with Grafana Alloy on each instance forwarding telemetry",
      "MongoDB Atlas managed with Terraform; OIDC auth, IaC scanning (TFLint, Terrascan, Checkov), and quality gates (ESLint, Semgrep, OpenSSF Scorecard)"
    ],
    image: "/images/projects/mern-aws.png",
    githubUrl: "https://github.com/Passw0rd404/mern-ecommerce-DevOps-version",
    category: ["cloud", "devops"]
  },
  {
    id: "hivebox",
    title: "HiveBox — IoT Temperature API",
    description: "FastAPI service built from scratch that aggregates real-time sensor data, with Valkey caching and a full local observability stack.",
    longDescription: "A FastAPI application aggregating real-time temperature data from global IoT sensors, containerized and deployed on kind with caching and monitoring.",
    technologies: ["Kubernetes", "Containerization", "Observability", "Caching", "REST API"],
    features: [
      "Real-time temperature data from global IoT sensors (OpenSenseMap API)",
      "Valkey caching, Prometheus metrics, and a Grafana dashboard",
      "Full observability stack running locally, no cloud dependency"
    ],
    image: "/images/projects/hivebox.png",
    githubUrl: "https://github.com/Passw0rd404/HiveBox",
    category: ["kubernetes", "devops"]
  },
  {
    id: "healthai-labs",
    title: "HealthAI Labs — AI-Powered Health Platform",
    description: "AI health application built from scratch, integrating LLM APIs and containerized with Docker Compose.",
    longDescription: "My first end-to-end shipped AI-integrated service, built as a team project with Git branching and pull request workflows.",
    technologies: ["Containerization", "AI", "LLM Integration", "Team Collaboration"],
    features: [
      "Integrates 4 AI models, including the Gemini API",
      "Multi-service orchestration and environment variable management",
      "Team workflow with Git branching and pull requests"
    ],
    image: "/images/projects/healthai.png",
    githubUrl: "https://github.com/co-op-projects-to-boost-my-experience/HealthAI-Labs",
    category: ["ai"]
  }
];
