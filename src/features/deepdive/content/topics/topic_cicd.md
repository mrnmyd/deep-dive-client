# CI/CD: pipeline stages, GitHub Actions, blue-green and canary deployments

## In one line

CI/CD is the automated path from a code change to production. **CI** tests every change, and **CD** makes every passing change ready to release, safely and often.

## Why interviewers ask this

- Seniors own how code reaches production. Interviewers want to hear how you keep releases fast and safe.
- Release strategies, like canary and blue-green, are common design follow-ups: "How would you roll this out?"
- Database changes during a rollout are a classic hard question. It shows if you have really shipped to production.

## The terms

| Term                   | Meaning                                                   |
| ---------------------- | --------------------------------------------------------- |
| Continuous integration | Every change is merged often and tested automatically     |
| Continuous delivery    | Every change that passes can be released with one click   |
| Continuous deployment  | Every change that passes goes to production automatically |

Most teams do continuous delivery. Some go further to continuous deployment, which needs very good tests and monitoring.

## A typical pipeline

```mermaid
flowchart LR
  PR["Pull request"] --> F["Fast checks: lint, unit tests"]
  F --> M["Merge to main"]
  M --> B["Build and scan image"]
  B --> S["Deploy to staging"]
  S --> T["Smoke and integration tests"]
  T --> P["Release to production"]
  P --> V["Watch metrics, roll back if bad"]
```

| Stage                   | What it catches                                        |
| ----------------------- | ------------------------------------------------------ |
| Lint and format         | Style problems and simple bugs                         |
| Unit tests              | Broken logic                                           |
| Build                   | Compile errors                                         |
| Integration tests       | Problems with the database, queues or other services   |
| Security scans          | Known holes in dependencies and images, leaked secrets |
| Image build             | Creates one versioned artifact for every environment   |
| Staging and smoke tests | Wiring and configuration problems                      |
| Production checks       | Error rate and latency after the release               |

### Speed matters

- Aim for pull request checks in **under 10 minutes**. Slow pipelines make people batch changes, and big changes are riskier.
- Run jobs in parallel, and cache dependencies.
- Run very slow tests, like full end-to-end or load tests, on main or every night, not on every pull request.

### Build once, deploy many

Build the image **once** and tag it with the commit SHA. Deploy that same image to staging and then to production. Never rebuild for production, or you release something you did not test.

## GitHub Actions example

```yaml
# CI for a Spring Boot service: test, then build and push an image
name: ci
on: { pull_request: {}, push: { branches: [main] } }
permissions: { contents: read, packages: write }
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-java@v5
        with: { distribution: temurin, java-version: '25', cache: gradle }
      - run: ./gradlew check
  image:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with: { push: true, tags: 'ghcr.io/acme/orders:${{ github.sha }}' }
```

Good practices:

- **Least privilege:** set `permissions` so the job token can only do what it needs.
- **Pin third-party actions to a full commit SHA.** A tag like `@v3` can be moved by an attacker, as in the 2025 `tj-actions/changed-files` attack.
- **No long-lived cloud keys.** Use **OIDC**: the workflow gets a short-lived token from AWS or GCP for each run.
- **Protect production** with a GitHub environment that needs an approval and only allows the main branch.

### GitOps

With **GitOps**, the pipeline does not call `kubectl` itself. It updates the image tag in a Git repository with the deployment files. A tool in the cluster, like Argo CD or Flux, sees the change and applies it.

- Git is the record of what runs where.
- Rollback is a `git revert`.
- The cluster does not need to accept credentials from CI.

## Release strategies

| Strategy   | How it works                                           | Good                                   | Cost                                 |
| ---------- | ------------------------------------------------------ | -------------------------------------- | ------------------------------------ |
| Recreate   | Stop all old, start all new                            | Simple                                 | Downtime                             |
| Rolling    | Replace instances a few at a time                      | No downtime; Kubernetes default        | Old and new run together for a while |
| Blue-green | Start a full new copy, then switch all traffic         | Instant switch and rollback            | Double capacity during the release   |
| Canary     | Send a small share of traffic to the new version first | Small blast radius; decided by metrics | Needs good metrics and tooling       |

### Blue-green

```mermaid
flowchart LR
  U["Users"] --> LB["Load balancer"]
  LB -->|100%| Blue["Blue: current version"]
  LB -.->|0%, ready| Green["Green: new version"]
```

1. Deploy the new version to the idle environment (green) and test it there.
2. Switch the load balancer to green.
3. Keep blue running for a while. Rollback is switching back.

### Canary

```mermaid
flowchart LR
  T["Traffic"] --> Split{"Split"}
  Split -->|95%| Old["Current version"]
  Split -->|5%| New["Canary"]
  New --> M{"Errors and latency OK?"}
  M -->|yes| Up["Increase: 5, 25, 50, 100%"]
  M -->|no| Back["Roll back automatically"]
```

- Compare the canary with the current version, using the same metrics: error rate, p99 latency and key business numbers.
- Decide automatically, with rules like "error rate more than 1% above the baseline". Tools: Argo Rollouts, Flagger.
- The **blast radius**, how many users a bad release can hurt, stays small.

## Database changes during a rollout

During a rolling or canary release, old and new code run **at the same time** against the same database. So every schema change must work with both versions.

The **expand and contract** pattern renames a column in safe steps:

```mermaid
flowchart LR
  A["1. Add the new column"] --> B["2. Write to both columns"]
  B --> C["3. Backfill old rows"]
  C --> D["4. Read from the new column"]
  D --> E["5. Stop writing the old one"]
  E --> F["6. Drop the old column"]
```

- Each step is a separate release, and each one can be rolled back.
- Never rename or drop a column in the same release as the code that stops using it.
- Run migrations with a tool like Flyway or Liquibase, as a step before the new code starts.
- Large tables need care: add indexes without locking (in Postgres, `CREATE INDEX CONCURRENTLY`) and backfill in small batches.

## Feature flags

A **feature flag** turns a feature on or off at runtime, without a new release. It separates **deploy** (code is in production) from **release** (users can see it).

```java
// The new flow is deployed but only active for users in the flag's rollout
if (flags.isEnabled("new-checkout", user.id())) {
    return newCheckout.start(cart);
}
return oldCheckout.start(cart);
```

- Turn features on for staff first, then 1%, then everyone.
- Turn a broken feature off in seconds, without a rollback. This is a **kill switch**.
- Remove old flags. Every flag is a branch in the code that someone must test.

Tools include LaunchDarkly, Unleash and OpenFeature-based SDKs.

## Branching

- **Trunk-based development:** small branches that live a day or two, merged to main often. This is the usual choice for CI/CD.
- **Long-lived feature branches** merge late and cause big conflicts. Use feature flags instead to hide unfinished work.

## Common mistakes

- **Slow pipelines.** People stop running them, or bundle many changes into one risky release.
- **Flaky tests.** Retrying until green trains people to ignore failures. Quarantine and fix them.
- **Rebuilding for each environment.** Production then runs an image that was never tested.
- **Schema changes that break old code.** The old pods fail during the rollout.
- **No automatic rollback.** A bad release waits for a person to notice.
- **Long-lived cloud keys in CI secrets.** Use OIDC with short-lived tokens.
- **Third-party actions pinned to tags.** A moved tag can run an attacker's code in your pipeline.

## How to answer in the interview

_Q: How would you move a team from monthly to daily releases?_
A: I would make each release cheap and safe. First, a fast pipeline with good tests, so every merge is ready to ship. Then automated rollouts with metrics and automatic rollback, so a bad release is caught quickly. I add feature flags to separate deploy from release, and push for small pull requests, because small changes are less risky.

_Q: What is the difference between blue-green and canary?_
A: Blue-green runs a full new copy and switches all traffic at once, with an instant switch back. Canary sends a small share of traffic to the new version first and increases it while metrics stay healthy. Canary limits how many users a bad release can hurt, but it needs good metrics and tooling. Blue-green is simpler, but it needs double capacity, and a problem hits everyone at the switch.

_Q: How do you change a database schema with zero downtime?_
A: I use expand and contract. First I add the new column, then release code that writes both, then backfill, then switch reads to the new column. Only after that do I stop writing the old column and drop it. Each step is its own release, so old and new code always work with the schema in between.

_Q: What should run before merge, and what after?_
A: Before merge, I run fast checks: lint, unit tests, a build and security scans, in under about 10 minutes. After merge, I build the image once, deploy to staging, and run integration and smoke tests. Very slow suites, like full end-to-end and load tests, run every night or before a big release. The goal is quick feedback on pull requests without losing safety.

_Q: How do you secure a CI/CD pipeline?_
A: I give each job only the permissions it needs, and I use OIDC instead of long-lived cloud keys. I pin third-party actions to a commit SHA, because tags can be moved. Production deploys need an approved environment and come only from main. I also scan dependencies and images, and keep secrets out of logs.

_Q: A release passed all checks but users report errors. What do you do?_
A: I roll back first, or turn off the feature flag, and investigate afterwards. Then I compare metrics before and after the release and look at the diff and the logs. Once I find the cause, I add a test that would have caught it. I also ask why the canary or our checks missed it, and improve them.

_Q: What are feature flags good for, and what is their cost?_
A: They let us deploy code without releasing it, roll features out to a small share of users, and switch them off in seconds. They also allow A/B tests. The cost is more code paths to test and old flags that pile up. So each flag has an owner and an end date, and we remove it once the rollout is done.

## Words to know

| Term                    | Meaning                                                          |
| ----------------------- | ---------------------------------------------------------------- |
| Pipeline                | The automated steps from a code change to a release.             |
| Artifact                | The built output, like an image, that gets deployed.             |
| Rolling update          | Replacing instances a few at a time.                             |
| Blue-green              | Two full environments; traffic switches from one to the other.   |
| Canary                  | Releasing to a small share of users first.                       |
| Blast radius            | How many users a failure can affect.                             |
| Rollback                | Going back to the previous version.                              |
| Expand and contract     | Changing a schema in safe steps that work with old and new code. |
| Feature flag            | A runtime switch that turns a feature on or off.                 |
| Kill switch             | A flag used to turn a broken feature off quickly.                |
| GitOps                  | Deploying by changing files in Git, which a tool then applies.   |
| OIDC                    | A way for CI to get short-lived cloud credentials for each run.  |
| Trunk-based development | Small, short-lived branches merged to main often.                |
| Flaky test              | A test that sometimes passes and sometimes fails with no change. |
