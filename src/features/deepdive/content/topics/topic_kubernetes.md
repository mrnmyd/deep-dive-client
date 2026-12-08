# Kubernetes: pods, ReplicaSets, deployments, services, ConfigMaps, ingress

## In one line

Kubernetes (K8s) runs containers across many machines. You describe the state you want, like "three copies of this service", and Kubernetes keeps the cluster in that state.

## Why interviewers ask this

- Most backend services run on Kubernetes. Interviewers expect you to deploy, expose and debug a service on it.
- Many outages come from Kubernetes settings: missing probes, wrong memory limits, or rollouts with no safety.
- Seniors are expected to know the trade-offs too, including when Kubernetes is more than a team needs.

## How a cluster works

```mermaid
flowchart LR
  subgraph CP["Control plane"]
    API["API server"]
    E[("etcd")]
    S["Scheduler"]
    C["Controllers"]
  end
  subgraph N["Worker node"]
    K["kubelet"]
    P1["Pod"]
    P2["Pod"]
  end
  API --> E
  S --> API
  C --> API
  K --> API
  K --> P1
  K --> P2
```

| Part        | Job                                                                             |
| ----------- | ------------------------------------------------------------------------------- |
| API server  | The front door. Every read and change goes through it.                          |
| etcd        | A key-value store that holds the whole cluster state                            |
| Scheduler   | Picks a node for each new pod, based on requests and rules                      |
| Controllers | Loops that compare the wanted state with the real state, and fix the difference |
| kubelet     | The agent on each node. It starts and watches the pods.                         |
| CNI plugin  | Gives pods their network, for example Cilium or Calico                          |

This loop of "compare and fix" is called **reconciliation**. It is the main idea of Kubernetes.

## Main objects

```mermaid
flowchart TD
  D["Deployment"] --> R["ReplicaSet"]
  R --> P1["Pod"]
  R --> P2["Pod"]
  P1 --> C1["App container"]
  P1 --> C2["Sidecar container"]
```

| Object                | What it is                                                               |
| --------------------- | ------------------------------------------------------------------------ |
| Pod                   | The smallest unit: one or more containers that share network and storage |
| ReplicaSet            | Keeps N copies of a pod running                                          |
| Deployment            | Manages ReplicaSets, for rolling updates and rollbacks                   |
| StatefulSet           | Like a Deployment, but each pod has a stable name and its own disk       |
| DaemonSet             | One pod on every node, for example a log agent                           |
| Job / CronJob         | A task that runs to the end, once or on a schedule                       |
| Service               | A stable name and address for a group of pods                            |
| Ingress / Gateway     | HTTP routing from outside into Services                                  |
| ConfigMap / Secret    | Configuration and sensitive values for pods                              |
| PersistentVolumeClaim | A request for storage                                                    |

You almost never create pods directly. A bare pod is not replaced when it dies. Use a Deployment.

## A Deployment

```yaml
# Three replicas, safe rolling updates, probes and resources
apiVersion: apps/v1
kind: Deployment
metadata: { name: orders }
spec:
  replicas: 3
  selector: { matchLabels: { app: orders } }
  strategy:
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }
  template:
    metadata: { labels: { app: orders } }
    spec:
      containers:
        - name: orders
          image: registry.example.com/orders:1.8.2
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 250m, memory: 512Mi }
            limits: { memory: 512Mi }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }
          livenessProbe: { httpGet: { path: /actuator/health/liveness, port: 8080 } }
          startupProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
            failureThreshold: 30
```

### Rolling updates

- When you change the pod template, the Deployment creates a new ReplicaSet.
- It starts new pods and removes old ones step by step.
- `maxUnavailable: 0` means the number of ready pods never drops below three.
- `kubectl rollout undo deployment/orders` goes back to the previous version.

## Resources

| Setting      | Meaning                                     | What happens when exceeded          |
| ------------ | ------------------------------------------- | ----------------------------------- |
| Request      | The amount the scheduler reserves on a node | Nothing; it is a reservation        |
| CPU limit    | The most CPU the container may use          | The container is slowed (throttled) |
| Memory limit | The most memory the container may use       | The container is killed (OOMKilled) |

- Always set **requests**. Without them, the scheduler packs too many pods on one node.
- Set the **memory limit** equal to the memory request. This makes memory use predictable.
- Many teams set **no CPU limit**. Throttling can add latency even when the node has spare CPU. The CPU request still gives each pod its fair share.

## Probes

| Probe     | Question                       | When it fails                        |
| --------- | ------------------------------ | ------------------------------------ |
| Readiness | Can this pod take traffic now? | It is removed from the Service       |
| Liveness  | Is this pod stuck?             | Kubernetes restarts the container    |
| Startup   | Has the app finished starting? | Liveness waits until this one passes |

- Readiness can check that key dependencies work. Liveness should only check the process itself.
- If liveness checks the database, a database outage restarts every pod. That makes the outage worse.
- Spring Boot Actuator has separate liveness and readiness endpoints for this.

## Services

Pod IP addresses change every time a pod restarts. A **Service** gives a stable name and virtual IP for a group of pods, chosen by labels.

```yaml
# A stable internal address for all pods labelled app=orders
apiVersion: v1
kind: Service
metadata: { name: orders }
spec:
  selector: { app: orders }
  ports: [{ port: 80, targetPort: 8080 }]
```

| Type         | Reachable from                                    |
| ------------ | ------------------------------------------------- |
| ClusterIP    | Inside the cluster only. The default.             |
| NodePort     | A fixed port on every node                        |
| LoadBalancer | A cloud load balancer, created for you            |
| Headless     | DNS returns each pod's IP; used with StatefulSets |

Inside the cluster, other pods call `http://orders` in the same namespace, or `orders.shop.svc.cluster.local` from anywhere. Only ready pods get traffic.

## Getting traffic in: Ingress and Gateway API

- An **Ingress** routes HTTP traffic by host and path to Services. It needs an **ingress controller** to work.
- The **Gateway API** is the newer standard for the same job. It is more expressive, with clear roles for platform teams and app teams.
- The community ingress-nginx controller was scheduled for retirement in March 2026. For new clusters, use the Gateway API with a maintained implementation.

```yaml
# Gateway API: send api.example.com/orders to the orders Service
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: orders }
spec:
  parentRefs: [{ name: public-gateway }]
  hostnames: [api.example.com]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /orders } }]
      backendRefs: [{ name: orders, port: 80 }]
```

## ConfigMaps and Secrets

- A **ConfigMap** holds normal settings, like log levels or feature flags.
- A **Secret** holds passwords, tokens and keys.
- Pods read them as environment variables or as mounted files. Files can update without a restart.

Secrets are only **base64-encoded**, which is not encryption. Turn on encryption at rest for etcd, and limit who can read Secrets with RBAC.

Many teams keep the real values in a secret manager, like Vault or AWS Secrets Manager. The External Secrets Operator then copies them into the cluster.

## Storage and stateful apps

- A **PersistentVolumeClaim (PVC)** asks for storage, for example 50 GB of SSD.
- A **StorageClass** says which kind of cloud disk to create.
- A **StatefulSet** gives each pod a stable name (`db-0`, `db-1`) and its own PVC, which stays when the pod restarts.

For databases, prefer a managed service like Amazon RDS. If you must run one in Kubernetes, use an **operator**, like CloudNativePG for Postgres. An operator handles failover and backups for you.

## Scaling

| Tool                          | What it scales                                         |
| ----------------------------- | ------------------------------------------------------ |
| Horizontal Pod Autoscaler     | The number of pods, from CPU, memory or custom metrics |
| KEDA                          | Pods, from event sources like queue length             |
| Cluster Autoscaler, Karpenter | The number of nodes, when pods do not fit              |
| Vertical Pod Autoscaler       | The CPU and memory requests of pods                    |

The HPA reacts to load. It needs correct CPU requests, because it measures usage as a percentage of the request.

## Staying available

- Run at least **two replicas**, ideally spread across zones with topology spread constraints.
- Add a **PodDisruptionBudget**, so node maintenance never removes too many pods at once.
- Handle **graceful shutdown**. Kubernetes sends `SIGTERM`, then waits for the grace period. Spring Boot can finish in-flight requests with `server.shutdown=graceful`.
- Since Kubernetes 1.33, **native sidecar containers** are stable. They start before the app and stop after it.

## Debugging

```bash
# The usual order when a pod is not healthy
kubectl get pods -n shop                       # status: Pending, CrashLoopBackOff, OOMKilled?
kubectl describe pod orders-7d9c-x2k -n shop   # events: scheduling, probes, image pulls
kubectl logs orders-7d9c-x2k -n shop --previous   # logs of the crashed container
kubectl get events -n shop --sort-by=.lastTimestamp
```

| Status             | Usual cause                                            |
| ------------------ | ------------------------------------------------------ |
| Pending            | No node has enough free CPU or memory for the requests |
| ImagePullBackOff   | Wrong image name or tag, or no access to the registry  |
| CrashLoopBackOff   | The app crashes at start: bad config, missing secret   |
| OOMKilled          | The container used more memory than its limit          |
| Running, not ready | The readiness probe fails                              |

## Common mistakes

- **No resource requests.** Nodes get overloaded, and pods are killed under pressure.
- **Liveness probe that checks dependencies.** One database problem restarts every pod.
- **One replica.** Every deploy or node problem is an outage.
- **No PodDisruptionBudget.** Node upgrades can take all pods down at once.
- **Treating Secrets as encrypted.** Base64 is not encryption.
- **Using `latest` image tags.** You cannot tell which version runs, or roll back cleanly.
- **Running a database by hand in Kubernetes.** Use a managed service or an operator.

## How to answer in the interview

_Q: What is the difference between a Deployment and a ReplicaSet?_
A: A ReplicaSet only keeps a number of identical pods running. A Deployment manages ReplicaSets over time. When I change the image, the Deployment creates a new ReplicaSet and moves pods to it step by step. It also keeps the old ReplicaSet, so I can roll back quickly.

_Q: How do you get a zero-downtime deployment?_
A: I use a rolling update with `maxUnavailable` set to zero, so new pods must be ready before old ones go. A correct readiness probe makes sure traffic only reaches ready pods. Old pods shut down gracefully and finish their in-flight requests. For risky changes, I add a canary step on top of this.

_Q: What is the difference between liveness and readiness probes?_
A: Readiness asks if the pod can take traffic now; if not, it is removed from the Service. Liveness asks if the process is stuck; if so, Kubernetes restarts it. I keep liveness simple and never check the database there. Otherwise a database problem would restart every pod and make things worse.

_Q: What is the difference between requests and limits?_
A: Requests are what the scheduler reserves when it places a pod on a node. Limits are the maximum the container may use. Going over the CPU limit slows the container, and going over the memory limit kills it. I always set requests, set the memory limit equal to the request, and often leave out the CPU limit to avoid throttling.

_Q: How does service discovery work in Kubernetes?_
A: Each Service gets a DNS name, like `orders.shop.svc.cluster.local`. The Service selects pods by label, and only ready pods receive traffic. Kubernetes keeps the list of pod addresses up to date as pods come and go. So callers use a stable name and never need pod IPs.

_Q: How would you run a database on Kubernetes?_
A: My first choice is a managed database, like RDS, because backups and failover are handled for me. If it must run inside the cluster, I use a StatefulSet through an operator, like CloudNativePG. Each pod gets a stable name and its own persistent volume. The operator handles primary election, failover and backups.

_Q: When would you not use Kubernetes?_
A: For a small team with a few services, Kubernetes can cost more than it gives. Someone must run upgrades, networking, security and monitoring for the cluster. A simpler platform, like Cloud Run, ECS or a managed app service, may be enough. Kubernetes pays off when there are many services and teams.

## Words to know

| Term                | Meaning                                                             |
| ------------------- | ------------------------------------------------------------------- |
| Cluster             | A group of machines that Kubernetes manages together.               |
| Node                | One machine in the cluster.                                         |
| Pod                 | One or more containers that run together on one node.               |
| Reconciliation      | Comparing the wanted state with the real state, and fixing the gap. |
| Deployment          | Runs and updates a set of identical pods.                           |
| Rolling update      | Replacing pods step by step, without downtime.                      |
| Service             | A stable name and address for a group of pods.                      |
| Probe               | A regular check that Kubernetes runs on a container.                |
| Request / limit     | Reserved / maximum CPU and memory for a container.                  |
| OOMKilled           | Killed because it used more memory than its limit.                  |
| Throttling          | Slowing a container down because it hit its CPU limit.              |
| Gateway API         | The newer Kubernetes standard for routing outside traffic.          |
| Operator            | A controller that runs a complex app, like a database, for you.     |
| PodDisruptionBudget | A rule that limits how many pods can be stopped at once.            |
