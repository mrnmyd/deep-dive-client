# Docker: Dockerfile, layers, multi-stage builds, networks, volumes

## In one line

Docker packages your app and everything it needs to run into an **image**. The same image then runs the same way on a laptop, in CI and in production.

## Why interviewers ask this

- Almost every backend service ships as a container. Interviewers expect you to write a good Dockerfile.
- Slow builds, huge images and containers running as root are common problems. They want to see that you know the fixes.
- Docker is the base for Kubernetes. If you understand images and containers, the next topic is much easier.

## Images and containers

```mermaid
flowchart LR
  D["Dockerfile + code"] --> B["docker build"]
  B --> I["Image"]
  I --> P["docker push"]
  P --> R["Registry"]
  R --> Run["docker run"]
  Run --> C["Container"]
```

- An **image** is a read-only package: your app, a runtime and system files.
- A **container** is a running copy of an image. You can start many containers from one image.
- A **layer** is one step of the image. Each Dockerfile instruction that changes files adds a layer.
- A **registry** stores images, for example Docker Hub, Amazon ECR or GitHub Container Registry.

### Containers are not virtual machines

| Point      | Container                               | Virtual machine (VM)           |
| ---------- | --------------------------------------- | ------------------------------ |
| Kernel     | Shares the host's Linux kernel          | Has its own kernel and full OS |
| Start time | Usually under a second to a few seconds | Tens of seconds or more        |
| Size       | Megabytes                               | Gigabytes                      |
| Isolation  | Good, but weaker than a VM              | Strong                         |

Containers are isolated with Linux features:

- **Namespaces** give each container its own view of processes, network and files.
- **cgroups** limit how much CPU and memory a container can use.

## A good Dockerfile for Java

```dockerfile
# Multi-stage build: compile with a JDK, run with a small JRE
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN ./gradlew dependencies --no-daemon        # cached until build files change
COPY src ./src
RUN ./gradlew bootJar --no-daemon

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /src/build/libs/app.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
```

What each part does:

- **Two stages.** The first stage has the JDK and Gradle. The final image only has the JRE and the jar, so it is much smaller.
- **Dependencies before source code.** Code changes do not throw away the dependency layer, so builds stay fast.
- **`USER 10001`** runs the app as a normal user, not root.
- **`MaxRAMPercentage`** sizes the heap from the container's memory limit. Modern JVMs read the cgroup limit by themselves.

Spring Boot can also build an image with no Dockerfile: `./gradlew bootBuildImage` uses Cloud Native Buildpacks.

## Layer caching

Docker reuses a layer if the instruction and its inputs have not changed. Once one layer changes, every layer after it is rebuilt.

```dockerfile
# Slow: any code change reinstalls all packages
FROM node:24-alpine
WORKDIR /app
COPY . .
RUN npm ci

# Fast: packages are reinstalled only when the lock file changes
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["node", "server.js"]
```

The rule: put steps that **rarely change** first, and steps that **often change** last.

```mermaid
flowchart TD
  A["FROM base image: rarely changes"] --> B["COPY lock file"]
  B --> C["RUN npm ci: cached if lock file is the same"]
  C --> D["COPY source: changes on every commit"]
  D --> E["CMD"]
```

### Other build tips

- Add a **`.dockerignore`** file. Leave out `.git`, `node_modules` and build output, so the build context stays small.
- **BuildKit** is the default builder. It supports **cache mounts** that keep package caches between builds: `RUN --mount=type=cache,target=/root/.m2 ./mvnw package`.
- In CI, reuse the layer cache from the registry or the CI cache. Otherwise every build starts from zero.

## Image size

| Base image                           | Rough size       | Notes                             |
| ------------------------------------ | ---------------- | --------------------------------- |
| Full JDK image                       | 300–450 MB       | Only for the build stage          |
| JRE image (`eclipse-temurin:25-jre`) | About 100–200 MB | Good default for Java apps        |
| Distroless Java                      | About 100–200 MB | No shell, fewer packages to patch |
| `scratch` + static binary (Go)       | 10–20 MB         | Nothing but your binary           |

Smaller images pull faster, start faster and contain fewer packages that can have security holes.

## Networks

```bash
# Containers on the same user-defined network find each other by name
docker network create app-net
docker run -d --name redis --network app-net redis:8
docker run -d --name api --network app-net -p 8080:8080 my-api:1.4.2
# Inside "api", the host name "redis" resolves to the Redis container
```

| Driver  | Use                                            |
| ------- | ---------------------------------------------- |
| bridge  | The default. Containers on one host.           |
| host    | The container uses the host's network directly |
| overlay | Networks across several hosts (Docker Swarm)   |
| none    | No network at all                              |

- Use a user-defined network, so containers can find each other by name. The old `--link` flag is a legacy feature.
- `-p 8080:8080` publishes a container port on the host.
- In Kubernetes, a network plugin (CNI), like Cilium or Calico, handles networking instead.

## Volumes

A container's own file system is temporary. When you remove the container, its files are gone.

```bash
# Named volume: Docker manages where the data lives
docker run -d -v pgdata:/var/lib/postgresql/data postgres:17

# Bind mount: a folder from your machine, useful in development
docker run -d -v "$PWD/config:/app/config:ro" my-api:1.4.2
```

| Type         | Good for                                   |
| ------------ | ------------------------------------------ |
| Named volume | Database data and other data you must keep |
| Bind mount   | Local development, config files            |
| tmpfs        | Temporary files kept only in memory        |

In Kubernetes, the same idea is a **PersistentVolumeClaim** backed by a cloud disk.

## Docker Compose

Compose starts several containers together. It is the usual tool for local development.

```yaml
# compose.yaml: the app with Postgres and Redis for local development
services:
  api:
    build: .
    ports: ['8080:8080']
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/app
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:17
    environment: { POSTGRES_PASSWORD: dev-only }
    volumes: ['pgdata:/var/lib/postgresql/data']
    healthcheck:
      test: ['CMD', 'pg_isready', '-U', 'postgres']
  redis:
    image: redis:8
volumes:
  pgdata:
```

- Run it with `docker compose up`. The old `docker-compose` command and the top-level `version:` key are no longer needed.
- `depends_on` with `service_healthy` waits until the database is really ready, not just started.
- Spring Boot can start Compose services for you in development with `spring-boot-docker-compose`.

## Security

- **Do not run as root.** Add a `USER` line. A root process that escapes the container is root on the host.
- **Pin versions.** Use `postgres:17.6` or an image digest, not `latest`. `latest` changes without warning.
- **Scan images** in CI with a tool like Trivy or Grype, and fix serious findings before release.
- **Never put secrets in the image.** Every layer is kept, so a deleted secret is still inside an earlier layer. Use BuildKit secret mounts at build time, and a secret store at runtime.
- **Limit what the container can do.** Drop Linux capabilities with `--cap-drop=ALL`, and use a read-only file system where you can.
- **Set resource limits.** `--memory` and `--cpus` stop one container from starving the others.

## Logging

Write logs to **stdout and stderr**, not to files inside the container. Docker and Kubernetes collect stdout, and files disappear with the container.

## Common mistakes

- **Copying all source code before installing dependencies.** Every code change reinstalls everything.
- **Shipping the build tools.** Use a multi-stage build.
- **Running as root.** Add a non-root `USER`.
- **Using `latest` in production.** You cannot tell which version is running.
- **Secrets in the Dockerfile or in a layer.** They stay in the image history.
- **No `.dockerignore`.** Huge build contexts and slow builds.
- **No volume for a database.** The data is lost when the container is removed.

## How to answer in the interview

_Q: What is the difference between a container and a virtual machine?_
A: A VM has its own kernel and a full operating system, so it is heavy and slow to start. A container shares the host's kernel and isolates processes with namespaces and cgroups. So containers are small and start in seconds. The trade-off is weaker isolation, which is why some platforms run containers inside small VMs.

_Q: How does Docker layer caching work?_
A: Each instruction creates a layer, and Docker reuses it if the instruction and its input files have not changed. When one layer changes, every layer after it is rebuilt. So I copy the dependency files and install dependencies before I copy the source code. Then a normal code change only rebuilds the last few layers.

_Q: Why use a multi-stage build?_
A: The build needs a JDK, Gradle and many tools, but the running app only needs a JRE and the jar. The first stage builds the jar, and the final stage copies only the jar into a small runtime image. The image becomes several times smaller. It pulls faster and has fewer packages that can contain security problems.

_Q: How do you keep secrets out of Docker images?_
A: I never use `COPY` or `ENV` for secrets, because every layer stays in the image history. If the build needs a secret, like a private package token, I use a BuildKit secret mount. At runtime, the platform injects secrets from a secret store, like Kubernetes secrets or AWS Secrets Manager. I also scan images in CI for secrets by mistake.

_Q: A container crashes right after it starts. How do you debug it?_
A: First I read `docker logs` for the error. If that is not enough, I start the image with a shell as the entry point and check the files, the environment variables and the user. Common causes are a missing variable, a wrong file path or a permission problem from running as a non-root user. For Java, I also check that the memory limit is not too small for the heap.

_Q: How does a Java app behave with container memory limits?_
A: Modern JVMs read the container's cgroup limit and size the heap from it. By default the heap is only a quarter of the limit, so I usually set `-XX:MaxRAMPercentage` to around 75. The rest is for metaspace, threads and direct memory. If total memory goes over the limit, the kernel kills the container with an out-of-memory error.

## Words to know

| Term              | Meaning                                                          |
| ----------------- | ---------------------------------------------------------------- |
| Image             | A read-only package with the app and everything it needs.        |
| Container         | A running copy of an image.                                      |
| Layer             | One cached step of an image.                                     |
| Registry          | A server that stores images.                                     |
| Dockerfile        | The file with the steps to build an image.                       |
| Multi-stage build | A Dockerfile with a build stage and a smaller final stage.       |
| Build context     | The files sent to Docker when you build.                         |
| Namespace         | A Linux feature that gives a process its own view of the system. |
| cgroup            | A Linux feature that limits CPU and memory.                      |
| Volume            | Storage that lives outside the container.                        |
| BuildKit          | Docker's current build engine.                                   |
| Image digest      | A fixed hash that names one exact image version.                 |
| Attack surface    | All the places where an attacker could get in.                   |
| Overhead          | The extra cost (CPU, memory, time) that something adds.          |
