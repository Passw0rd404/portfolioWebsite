---
title: "Kubernetes Secrets Management: Storage, Delivery, and Consumption"
date: "2026-11-29"
summary: "A practical guide to Kubernetes secret management, separating storage, delivery, and consumption across Kubernetes Secrets, GitOps tools, external secret managers, and workload identity."
cover: "/images/blog/kubernetes-secrets/kubernetes-secrets.png"
tags: ["Kubernetes", "DevOps", "Security", "GitOps", "Secret Management"]
published: true
---

The key distinction is that **storing a secret, delivering it to a workload, and consuming it are three different problems**. A tool might solve one of them, several of them, or connect the layers together.

This guide separates Kubernetes secret management into storage, delivery, and consumption, then compares the available technologies by the role they play.

### How do people store secrets in Kubernetes?

Imagine you're deploying an application to Kubernetes. It needs a database password, an API token, and perhaps credentials to access an external service.

Where should those secrets live? How do they get from their storage location into the application? And once they arrive, how does the application actually use them?

There isn't one universal answer. Kubernetes offers a native Secret resource, but in real-world environments, teams often combine Kubernetes with external secret-management platforms and delivery tools.

To understand the available solutions, it helps to separate secret management into **three distinct layers**.

### The three layers of secret management

Think of secret management as three separate responsibilities:

#### Layer 1 — Secret storage and management

**Where do the actual secrets live, and how are they protected and managed?**

This layer answers questions such as:

- Where is the source of truth for a database password?
- Are secrets stored in Git, a dedicated secret platform, or a cloud provider?
- How are they encrypted, accessed, rotated, and audited?

Common options include:

| Technology            | Where secrets live                                    |
| --------------------- | ----------------------------------------------------- |
| Kubernetes Secrets    | Inside the Kubernetes API and etcd                    |
| Sealed Secrets        | Encrypted in Git; decrypted by the cluster controller |
| SOPS + age            | Encrypted configuration files, commonly stored in Git |
| HashiCorp Vault       | Centralized secret-management platform                |
| OpenBao               | Open-source centralized secret-management platform    |
| AWS Secrets Manager   | AWS-managed secret storage                            |
| Azure Key Vault       | Azure-managed secret storage                          |
| Google Secret Manager | Google-managed secret storage                         |

#### Layer 2 — Secret delivery and synchronization

**How do secrets get from their storage location to the workload?**

Having a secret stored securely doesn't automatically make it available to a Kubernetes Pod.

This layer handles retrieving secrets, synchronizing them into Kubernetes, or making them available to containers as files.

Common options include:

| Technology                      | How it delivers secrets                                                  |
| ------------------------------- | ------------------------------------------------------------------------ |
| External Secrets Operator (ESO) | Retrieves secrets from external providers and creates Kubernetes Secrets |
| Secrets Store CSI Driver        | Mounts external secrets into Pods as files                               |
| Vault Agent Injector            | Retrieves secrets and renders them into files inside Pods                |
| Sealed Secrets Controller       | Decrypts Sealed Secrets into Kubernetes Secrets                          |

#### Layer 3 — Secret consumption

**How does the application actually use the secret?**

Once the secret reaches the workload, the application needs a way to consume it.

The common approaches are:

- Environment variables.
- Mounted files.
- Application API calls to a secret-management service.

For example, an application might read `DATABASE_PASSWORD` from an environment variable, read `/mnt/secrets/database-password` from a mounted file, or retrieve a credential directly from Vault using an authenticated API request.

These are different ways to consume a secret, regardless of where it was originally stored.

---

### Why separating these layers matters

Consider an application that needs a database password.

You could store that password in AWS Secrets Manager, use External Secrets Operator to retrieve it, create a Kubernetes Secret, and inject it into the application as an environment variable.

That architecture involves all three layers:

1. **Storage:** AWS Secrets Manager holds the actual password.
2. **Delivery:** ESO retrieves the password and creates a Kubernetes Secret.
3. **Consumption:** Kubernetes injects the Secret into the application as an environment variable.

Alternatively, you could store the password in Vault, use Vault Agent to retrieve it and render it into a file, and configure the application to read that file.

The storage platform changed, the delivery mechanism changed, and the consumption method changed.

This is why comparing Vault, ESO, Sealed Secrets, and CSI as if they were direct alternatives can be misleading. They don't all solve the same problem.

Let's examine each layer.

## Layer 1 — Secret storage and management

This layer is about the source of truth: where secrets are kept and how they are protected.

### 1. Kubernetes Secrets

Kubernetes has a native resource called `Secret`.

For example:

```
apiVersion: v1
kind: Secret
metadata:
  name: database-credentials
  namespace: app
type: Opaque
stringData:
  username: app_user
  password: super-secret-password
```

A Pod can consume it directly:

```
apiVersion: v1
kind: Pod
metadata:
  name: application
spec:
  containers:
    - name: app
      image: my-app:latest
      env:
        - name: DATABASE_USERNAME
          valueFrom:
            secretKeyRef:
              name: database-credentials
              key: username
        - name: DATABASE_PASSWORD
          valueFrom:
            secretKeyRef:
              name: database-credentials
              key: password
```

**Where are the secrets stored?**

Kubernetes stores Secret objects in its API data store, normally etcd.

An important detail: Base64 encoding is not encryption. Anyone who can read the Secret through the Kubernetes API can retrieve its decoded values.

You should configure encryption at rest for Secrets in etcd, restrict access through RBAC, and protect access to etcd and the control plane.

**When is this a good fit?**

- Small clusters and simple deployments.
- Development and testing environments.
- Environments where another mechanism securely creates Kubernetes Secrets.
- Applications that expect native Kubernetes Secret resources.

The native Secret resource is often the final destination for a secret, even when another platform is responsible for storing and delivering it.

### 2. Sealed Secrets



Sealed Secrets solves a common GitOps problem: how can you keep Kubernetes Secret manifests in Git without committing their plaintext values?

It consists of two main components:

- `kubeseal`: CLI used to encrypt a Kubernetes Secret.
- Sealed Secrets Controller: runs inside the Kubernetes cluster and decrypts the sealed resource.

The workflow looks like this:

```
Your plaintext secret
        |
        v
    kubeseal
        |
        v
Encrypted SealedSecret
        |
        v
      Git
        |
        v
     Argo CD
        |
        v
Kubernetes Sealed Secrets Controller
        |
        v
Kubernetes Secret
        |
        v
       Pod
```

You create a normal Kubernetes Secret locally, then encrypt it:

```
kubectl create secret generic database-credentials \
  --from-literal=username=app_user \
  --from-literal=password=super-secret-password \
  --dry-run=client \
  -o yaml > secret.yaml
```

Then seal it:

```
kubeseal \
  --format yaml \
  --cert public-cert.pem \
  < secret.yaml \
  > sealed-secret.yaml
```

You commit `sealed-secret.yaml` to Git instead of the original Secret.

Argo CD deploys the encrypted `SealedSecret` resource. The controller decrypts it and creates the ordinary Kubernetes Secret.

**Where do the secrets live?**

- In Git: encrypted values.
- In the cluster: the Sealed Secrets Controller holds the private key needed to decrypt them.
- After decryption: the resulting values exist in a normal Kubernetes Secret.

The controller's private key is extremely important. Back it up securely, restrict access to it, and plan how it will be recovered if the cluster is lost.

**When is this a good fit?**

- Small or medium-sized Kubernetes deployments.
- GitOps environments that want encrypted Secret manifests in Git.
- Projects that don't need a centralized secret-management platform.
- Environments where secrets are relatively static and Kubernetes-native consumption is sufficient.

**Important limitation:** Sealed Secrets doesn't provide a centralized secret platform with dynamic credentials, leases, or comprehensive secret lifecycle management. It protects secrets stored in Git, but the decrypted result is still a Kubernetes Secret.

### 3. SOPS + age

SOPS is a tool for encrypting sensitive values in structured configuration files.

Age is one of the encryption backends SOPS can use.

Unlike Sealed Secrets, SOPS isn't a Kubernetes controller. It doesn't watch resources or create Kubernetes Secrets by itself.

It encrypts files such as:

```
apiVersion: v1
kind: Secret
metadata:
  name: database-credentials
stringData:
  username: app_user
  password: super-secret-password
```

The encrypted version can be committed to Git:

```
apiVersion: v1
kind: Secret
metadata:
  name: database-credentials
stringData:
  username: ENC[AES256_GCM,data:...,iv:...,tag:...,type:str]
  password: ENC[AES256_GCM,data:...,iv:...,tag:...,type:str]
```

The exact encrypted output is generated by SOPS; the example above is illustrative.

#### How does age fit into this?

Age uses public-key cryptography.

- The public key (recipient) can be shared and used to encrypt data.
- The private key (identity) is required to decrypt it.

You can configure SOPS to encrypt files for an age recipient:

```
creation_rules:
  - path_regex: secrets/.*\.yaml$
    age: age1xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Then encrypt a file:

```
sops --encrypt --in-place secrets/database.yaml
```

And decrypt it when authorized:

```
sops --decrypt secrets/database.yaml
```

**Where do the secrets live?**

- In Git: encrypted configuration files.
- Outside Git: the private age identity needed to decrypt them.
- During deployment: plaintext becomes available to whichever process performs decryption.

#### How does SOPS work with Argo CD?

Argo CD does not automatically decrypt SOPS files.

You need an integration such as:

- A Config Management Plugin (CMP).
- KSOPS.
- Another supported decryption workflow.

The important architectural detail is that decryption may happen during Argo CD manifest generation.

That means plaintext secrets can exist inside the manifest-rendering environment and potentially its caches or intermediate outputs. You must secure the repo-server, its plugins, Redis, and any interfaces that could expose generated manifests.

This is an important consideration when deciding whether Argo CD should be responsible for decrypting application secrets.

**When is this a good fit?**

- GitOps repositories containing encrypted configuration files.
- Teams that want to encrypt more than just Kubernetes Secret resources.
- Environments where CI/CD or a controlled deployment process performs decryption.
- Projects that need a flexible encryption tool without operating a centralized secret platform.

**Important limitation:** SOPS protects files at rest. It doesn't provide a running secret-management service, automatically rotate credentials, or deliver secrets into Pods on its own.

### 4. HashiCorp Vault

Vault is a centralized secret-management platform.

Instead of storing secrets in every application's Git repository, you store and manage them in Vault.

Vault provides features such as:

- Centralized secret storage.
- Authentication and authorization policies.
- Audit logging.
- Secret versioning and rotation workflows.
- Dynamic secrets and temporary credentials.
- Leases and automatic expiration for supported secrets.

For example, you could store database credentials at:

```
secret/data/production/database
```

An authorized workload can authenticate to Vault and retrieve the credentials.

Vault can also generate dynamic database credentials. Rather than distributing one permanent database password to every application, Vault can create temporary credentials with specific permissions and a limited lifetime.

**Where do the secrets live?**

In Vault's storage backend, protected by Vault's security and access-control mechanisms.

**When is this a good fit?**

- Multiple clusters or environments.
- Organizations with many applications and teams.
- Centralized access policies and audit requirements.
- Dynamic credentials and short-lived secrets.
- Environments where secret rotation and lifecycle management are important.

Vault is more than encrypted storage. It is a platform for managing the complete lifecycle of secrets.

### 5. OpenBao

OpenBao is an open-source secret-management platform originating from the Vault ecosystem.

It provides a centralized platform for storing and managing secrets, with capabilities such as:

- Authentication methods.
- Access policies.
- Secret engines.
- Dynamic credentials.
- Leases and revocation.
- Auditing.

Its role in the architecture is similar to Vault's: it is a secret-management platform, not a Kubernetes secret-delivery mechanism by itself.

**When is this a good fit?**

- You want centralized secret management without depending on a cloud provider.
- You want an open-source platform for multi-cloud or hybrid environments.
- You need dynamic secrets and policy-based access.
- You are comfortable operating and maintaining the platform yourself.

OpenBao can be particularly useful when you want the same secret-management architecture across AWS, Azure, GCP, and self-hosted infrastructure.

### 6. Cloud-managed secret platforms

Cloud providers also offer managed secret storage.

| Platform     | Secret storage service |
| ------------ | ---------------------- |
| AWS          | AWS Secrets Manager    |
| Azure        | Azure Key Vault        |
| Google Cloud | Google Secret Manager  |

For example, AWS Secrets Manager can store a database password:

```
production/database
```

An application or an external integration with the right IAM permissions can retrieve it.

The main advantage is that the cloud provider operates the underlying service. You don't need to deploy and maintain your own Vault or OpenBao infrastructure.

**When is this a good fit?**

- Your infrastructure primarily runs on one cloud.
- You want managed availability and integration with cloud identity.
- You want to avoid operating another stateful platform.
- You want centralized secrets shared between Kubernetes and non-Kubernetes services.

The trade-off is that your secret-management architecture becomes more dependent on that cloud provider.

---

## Layer 2 — Secret delivery and synchronization

Now that we understand where secrets can live, we need to get them to Kubernetes workloads.

This is where tools such as ESO, Secrets Store CSI Driver, and Vault Agent become important.

They don't all work the same way.

### 1. External Secrets Operator (ESO)

ESO retrieves secrets from an external secret provider and creates Kubernetes Secret resources.

It supports providers such as:

- AWS Secrets Manager.
- HashiCorp Vault.
- Azure Key Vault.
- Google Secret Manager.
- Other supported secret backends.

Consider this architecture:

```
AWS Secrets Manager
        |
        | Retrieve secret
        v
External Secrets Operator
        |
        | Create / update
        v
Kubernetes Secret
        |
        v
       Pod
```

#### How does it work?

You install ESO into the cluster.

Then you configure a `SecretStore` or `ClusterSecretStore` to define how ESO authenticates to the external provider.

For example, with AWS Secrets Manager, ESO can use an IAM role associated with its workload identity.

You then create an `ExternalSecret`:

```
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: database-credentials
  namespace: app
spec:
  refreshInterval: 1h
  secretStoreRef:
    name: aws-secrets-manager
    kind: SecretStore
  target:
    name: database-credentials
    creationPolicy: Owner
  data:
    - secretKey: username
      remoteRef:
        key: production/database
        property: username
    - secretKey: password
      remoteRef:
        key: production/database
        property: password
```

ESO periodically retrieves the external secret and synchronizes the values into the Kubernetes Secret named `database-credentials`.

Your application can consume it using normal Kubernetes mechanisms.

#### Important distinction

ESO does not eliminate Kubernetes Secrets.

It retrieves the secret from an external platform and creates a Kubernetes Secret containing the retrieved values.

That means the secret still exists in the Kubernetes API and etcd, so encryption at rest and RBAC remain important.

**When is this a good fit?**

- You already use AWS Secrets Manager, Vault, OpenBao, or another supported provider.
- Your applications expect standard Kubernetes Secret resources.
- You want to keep plaintext secrets out of Git and out of Argo CD's manifest-rendering process.
- You want Kubernetes workloads to receive updated secret values through synchronization.

ESO is often a straightforward choice when you want an external source of truth but still want applications to consume native Kubernetes Secrets.

### 2. Secrets Store CSI Driver

The Secrets Store CSI Driver provides another way to deliver external secrets.

Instead of creating a Kubernetes Secret as the primary delivery mechanism, it mounts secrets directly into a Pod as files.

The architecture looks like this:

```
AWS Secrets Manager / Vault / Azure Key Vault
                  |
                  v
         Secrets Store CSI Driver
                  |
                  v
          Mounted Pod volume
                  |
                  v
                 Pod
```

For example, your application might receive:

```
/mnt/secrets/database-username
/mnt/secrets/database-password
```

The application reads the files rather than reading environment variables sourced from a Kubernetes Secret.

The driver uses a provider-specific integration to retrieve the external values.

**Does it create Kubernetes Secrets?**

Not necessarily.

The CSI driver can mount secrets as files without creating a Kubernetes Secret object.

It also supports an optional synchronization feature that creates Kubernetes Secrets, but that requires additional configuration and changes the security properties of the architecture.

**When is this a good fit?**

- Applications that naturally read credentials from files.
- You want to avoid creating Kubernetes Secret objects for the delivered values.
- You use an external secret platform and want direct volume-based delivery.
- You want to separate external secret storage from Kubernetes Secret storage.

Remember that mounted secrets are still available to the workload. Avoiding Kubernetes Secret objects doesn't mean the secret is invisible to the container or privileged node administrators.

### 3. Vault Agent Injector

Vault Agent Injector is a Kubernetes integration that allows Vault to deliver secrets directly into Pods.

It uses a sidecar container to authenticate to Vault, retrieve secrets, and render them into files in a shared volume.

The architecture looks like this:

```
             HashiCorp Vault
                    |
                    | Authenticate and retrieve
                    v
              Vault Agent
                    |
                    | Render secret files
                    v
             Shared Pod volume
                    |
                    v
              Application
```

For example, your application might read:

```
/vault/secrets/database
```

The file could contain:

```
username=app_user
password=super-secret-password
```

#### How does it work?

1. The application Pod is created with Vault Agent injection enabled.
2. The injector adds a Vault Agent sidecar and the required volume configuration.
3. The agent authenticates to Vault, commonly using the Pod's Kubernetes ServiceAccount.
4. Vault checks the associated policy and determines which secrets the workload can access.
5. The agent retrieves the permitted secrets.
6. The agent renders them into files in the shared volume.
7. The application reads those files.

Vault Agent can also manage token renewal and re-render secrets when supported by the secret type and configuration.

The application may still need to reload its configuration when a file changes.

**Does it create Kubernetes Secrets?**

No. The normal Vault Agent file-rendering approach does not require creating Kubernetes Secret objects.

**When is this a good fit?**

- You use Vault as your central secret-management platform.
- You want to deliver secrets directly as files.
- You want to avoid synchronizing secret values into Kubernetes Secrets.
- You need Vault authentication, policy enforcement, and supported lease-renewal behavior.

The trade-off is additional operational complexity. You must manage the Vault integration, injection configuration, sidecars, and application file-reload behavior.

---

## Layer 3 — Secret consumption

At this point, the secret has been delivered to the workload.

But how does the application use it?

There are three common approaches.

### 1. Environment variables

A Kubernetes Pod can receive secret values through environment variables.

For example:

```
env:
  - name: DATABASE_PASSWORD
    valueFrom:
      secretKeyRef:
        name: database-credentials
        key: password
```

The application reads:

```
echo "$DATABASE_PASSWORD"
```

**Advantages**

- Simple to configure.
- Supported by almost every application.
- Convenient for applications that already use environment-based configuration.

**Disadvantages**

- Environment variables are set when the container starts.
- Updating the underlying Kubernetes Secret does not update an already-running process's environment.
- A Pod restart is generally needed to pick up a changed value.
- Environment variables can be exposed through process inspection, debugging, or diagnostic tooling if access is not properly controlled.

Use environment variables when the application expects them and the secret rotation requirements are straightforward.

### 2. Mounted files

Kubernetes can mount a Secret as a volume.

For example:

```
volumes:
  - name: database-credentials
    secret:
      secretName: database-credentials

containers:
  - name: app
    image: my-app:latest
    volumeMounts:
      - name: database-credentials
        mountPath: /mnt/secrets
        readOnly: true
```

The application can read:

```
/mnt/secrets/username
/mnt/secrets/password
```

**Advantages**

- Applications can read credentials from files.
- Kubernetes Secret volume updates are eventually reflected in the mounted files.
- Some applications can reload configuration without restarting the Pod.

**Disadvantages**

- The application needs to support file-based configuration.
- Updates are not necessarily immediate.
- The application must reload changed credentials itself.
- A Secret mounted through `subPath` does not receive automatic updates.

Mounted files are often a good choice for applications that already support file-based credentials or need to reload configuration.

### 3. Application API calls

An application can also retrieve secrets directly from a secret-management platform.

For example:

```
Application
    |
    | Authenticate using workload identity
    v
Vault / AWS Secrets Manager
    |
    | Return authorized secret
    v
Application memory
```

The application uses an SDK or API to authenticate and retrieve the secret.

**Advantages**

- No need to synchronize the secret into a Kubernetes Secret.
- The application can retrieve secrets when needed.
- It can work well with dynamic credentials and short-lived tokens.

**Disadvantages**

- The application needs integration with the secret platform.
- It needs an authentication mechanism and network connectivity.
- You must handle failures, caching, token renewal, and credential expiration.
- Your application becomes more dependent on the external secret service.

This approach is useful when applications need dynamic credentials or have a strong requirement to retrieve secrets on demand.

---

## Putting the layers together: Real architectures

Now let's combine the three layers to see how different solutions fit together.

### Architecture 1 — Simple GitOps with Sealed Secrets


```
              Git repository
          Encrypted SealedSecret
                    |
                    v
                 Argo CD
                    |
                    v
       Sealed Secrets Controller
                    |
             Decrypt secret
                    |
                    v
           Kubernetes Secret
                    |
                    v
                   Pod
                    |
           Environment variable
```

| Layer       | Technology                           |
| ----------- | ------------------------------------ |
| Storage     | Sealed Secrets encrypted in Git      |
| Delivery    | Sealed Secrets Controller            |
| Consumption | Environment variable or mounted file |

**Good for:** Simple GitOps deployments where you want to keep encrypted secrets in Git without introducing a centralized secret platform.

### Architecture 2 — AWS Secrets Manager + ESO

```
          AWS Secrets Manager
                   |
                   | IAM workload identity
                   v
       External Secrets Operator
                   |
                   v
           Kubernetes Secret
                   |
                   v
                  Pod
                   |
          Environment variable
```

| Layer       | Technology                           |
| ----------- | ------------------------------------ |
| Storage     | AWS Secrets Manager                  |
| Delivery    | External Secrets Operator            |
| Consumption | Environment variable or mounted file |

**Good for:** EKS clusters where AWS is the main infrastructure provider and you want managed secret storage with Kubernetes-native consumption.

For AWS authentication, ESO can use EKS Pod Identity or IRSA, with IAM permissions restricted to the specific secrets it needs.

### Architecture 3 — OpenBao + ESO

```
                OpenBao
                   |
                   | Authenticate and retrieve
                   v
       External Secrets Operator
                   |
                   v
           Kubernetes Secret
                   |
                   v
                  Pod
                   |
          Environment variable
```

| Layer       | Technology                           |
| ----------- | ------------------------------------ |
| Storage     | OpenBao                              |
| Delivery    | External Secrets Operator            |
| Consumption | Environment variable or mounted file |

**Good for:** Multi-cloud and cloud-independent infrastructure where you want centralized secret management without tying the architecture to one cloud provider.

### Architecture 4 — Vault + ESO

```
             HashiCorp Vault
                    |
                    v
       External Secrets Operator
                    |
                    v
            Kubernetes Secret
                    |
                    v
                   Pod
                    |
           Environment variable
```

| Layer       | Technology                           |
| ----------- | ------------------------------------ |
| Storage     | HashiCorp Vault                      |
| Delivery    | External Secrets Operator            |
| Consumption | Environment variable or mounted file |

**Good for:** Organizations that already use Vault and want to distribute secrets to Kubernetes workloads through native Kubernetes Secret resources.

One important consideration: if you're using dynamic credentials with short leases, think carefully about how ESO's synchronization interval and the credential lifecycle interact. The application must not keep using credentials after they expire.

### Architecture 5 — Vault + Vault Agent Injector

```
               HashiCorp Vault
                     |
                     v
                Vault Agent
                     |
                     v
              Shared Pod volume
                     |
                     v
               Application Pod
                     |
                Reads files
```

| Layer       | Technology           |
| ----------- | -------------------- |
| Storage     | HashiCorp Vault      |
| Delivery    | Vault Agent Injector |
| Consumption | Mounted files        |

**Good for:** Environments where you want Vault to manage access and deliver secrets directly to applications without creating Kubernetes Secret objects.

This is especially interesting when using Vault's dynamic secrets and lease-management capabilities.

### Architecture 6 — Cloud Secret Manager + CSI Driver

```
          AWS Secrets Manager
                   |
                   v
        Secrets Store CSI Driver
                   |
                   v
           Mounted Pod files
                   |
                   v
                Application
```

| Layer       | Technology               |
| ----------- | ------------------------ |
| Storage     | AWS Secrets Manager      |
| Delivery    | Secrets Store CSI Driver |
| Consumption | Mounted files            |

**Good for:** Applications that read credentials from files and environments where you want external secret retrieval without necessarily creating Kubernetes Secret resources.

---

## Comparing the technologies

The following table summarizes the role each technology plays.

| Technology            | Main responsibility                          | Creates Kubernetes Secret?         |
| --------------------- | -------------------------------------------- | ---------------------------------- |
| Kubernetes Secrets    | Native secret storage                        | Already is one                     |
| Sealed Secrets        | Encrypt secrets for Git storage              | Yes, after decryption              |
| SOPS + age            | Encrypt configuration files                  | No, needs a deployment integration |
| Vault                 | Centralized secret management                | Not by itself                      |
| OpenBao               | Centralized secret management                | Not by itself                      |
| AWS Secrets Manager   | Cloud-managed secret storage                 | Not by itself                      |
| Azure Key Vault       | Cloud-managed secret storage                 | Not by itself                      |
| Google Secret Manager | Cloud-managed secret storage                 | Not by itself                      |
| ESO                   | External secret synchronization              | Yes                                |
| Secrets Store CSI     | External secret delivery as files            | Optional                           |
| Vault Agent           | External secret retrieval and file rendering | No, normally                       |

And for the consumption layer:

| Method                   | How the application receives the secret |
| ------------------------ | --------------------------------------- |
| Environment variable     | Injected into the container environment |
| Kubernetes Secret volume | Mounted as files                        |
| CSI volume               | External secrets mounted as files       |
| Vault Agent volume       | Vault-rendered files                    |
| Application API          | Retrieved by the application itself     |

## Important security considerations

Choosing a storage and delivery architecture doesn't automatically make the whole system secure.

There are a few important details to understand.

#### 1. Kubernetes Secrets are still sensitive

Even when you use ESO or Sealed Secrets, the resulting Kubernetes Secret needs protection.

Configure encryption at rest for etcd and restrict access using RBAC.

Also remember that users with permission to create Pods in a namespace may be able to create a Pod that mounts an existing Secret. Secret access therefore needs to account for indirect access through workload creation, not just permission to run `kubectl get secrets`.

#### 2. Avoid plaintext secrets in GitOps rendering

SOPS can be integrated into Argo CD, but the decrypted manifests may pass through Argo CD's manifest-generation environment and caches.

If your goal is to keep application plaintext secrets away from Argo CD, external retrieval through ESO, CSI, or Vault Agent is often a cleaner architecture.

#### 3. Workload identity is important

Avoid putting long-lived cloud credentials inside Kubernetes manifests just so ESO or an application can access an external secret manager.

For AWS, use EKS Pod Identity or IRSA. For other cloud platforms, use their workload identity mechanisms where available.

Give each workload or controller only the permissions it needs.

#### 4. Secret rotation needs to reach the application

Updating a secret in the storage platform is not the same as updating the application.

For example:

- ESO can synchronize a changed secret into Kubernetes.
- A Kubernetes Secret volume can eventually reflect the change.
- An environment variable in an already-running container will not automatically change.
- A CSI or Vault Agent file can be refreshed according to its configuration.
- The application must still be able to reload or reconnect using the new credentials.

Always consider the entire path from the original secret to the application using it.

#### 5. Dynamic credentials require lifecycle awareness

Vault and OpenBao can generate credentials with limited lifetimes.

This is more powerful than simply storing a permanent database password, but it also means your application must handle expiration, renewal, and reconnection.

The delivery mechanism must also support the lifecycle of the credentials being delivered.

---

## How should you choose?

There is no single best technology. The right architecture depends on where you want secrets stored, how they should be delivered, and what your applications support.

| Situation                                    | A reasonable starting architecture                            |
| -------------------------------------------- | ------------------------------------------------------------- |
| Small GitOps deployment                      | Sealed Secrets                                                |
| Encrypted configuration files in Git         | SOPS + age                                                    |
| EKS with AWS-managed secrets                 | AWS Secrets Manager + ESO                                     |
| Multi-cloud or provider-independent platform | OpenBao + ESO                                                 |
| Organization already using Vault             | Vault + ESO                                                   |
| Vault with direct file delivery              | Vault Agent Injector                                          |
| External secrets delivered as files          | Secrets Store CSI Driver                                      |
| Application needs dynamic credentials        | Vault/OpenBao + suitable direct delivery or agent integration |

### Final takeaway

The most important thing is to stop thinking of secret management as a single tool or a single Kubernetes resource.

Instead, ask three questions:

1. **Where is the secret stored and managed?** — Sealed Secrets, SOPS, Vault, OpenBao, AWS Secrets Manager, and other providers.
2. **How does the secret reach the workload?** — ESO, Secrets Store CSI Driver, Vault Agent, or Sealed Secrets Controller.
3. **How does the application consume it?** — Environment variables, mounted files, or API calls.

Once you separate these responsibilities, the architecture becomes much easier to understand.

You can change the storage platform without necessarily changing the application's consumption method. You can change the delivery mechanism without necessarily changing where the secret is stored. And you can choose the delivery method based on what the application actually supports.

**Secret management is not about choosing one tool. It's about designing the complete path a secret takes, from its source of truth to the application that needs it.**