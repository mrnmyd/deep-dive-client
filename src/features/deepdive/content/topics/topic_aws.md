# AWS: EC2, S3, RDS, Lambda, IAM, VPC

## In one line

AWS is the largest cloud platform. A backend engineer must know six core services well. They are EC2 for servers, S3 for files, RDS for databases, Lambda for functions, IAM for permissions and VPC for networking.

## Why interviewers ask this

- Most companies run on a public cloud, and AWS is the most common. Design answers often name AWS services.
- Interviewers check that you know the trade-offs: Lambda or containers, Multi-AZ or read replicas, public or private subnets.
- Many real security problems are cloud mistakes: public buckets, wide IAM permissions, open ports. Seniors must avoid them.

## A typical setup

```mermaid
flowchart LR
  U["Users"] --> CF["CloudFront"]
  CF --> ALB["Load balancer (public subnet)"]
  ALB --> App["ECS or EKS tasks (private subnet)"]
  App --> RDS[("RDS Postgres (private subnet)")]
  App --> Cache[("ElastiCache")]
  App --> S3[("S3")]
  App --> SQS["SQS"]
  SQS --> L["Lambda"]
```

- Users reach a CDN and a load balancer in **public subnets**.
- The app and the database live in **private subnets** with no direct internet access.
- Each part runs in at least **two availability zones (AZs)**. An AZ is a separate data centre inside one region.

## EC2

**EC2** gives you virtual machines, called **instances**. You choose the CPU, memory, disk and operating system.

| Family | Good for                                     |
| ------ | -------------------------------------------- |
| t      | Small, mostly idle workloads (burstable CPU) |
| m      | General purpose: balanced CPU and memory     |
| c      | CPU-heavy work: APIs, batch processing       |
| r      | Memory-heavy work: caches, in-memory data    |
| i      | Fast local disks                             |
| g, p   | GPUs, for machine learning                   |

A `g` in the name, like `m7g`, means an AWS **Graviton** (ARM) processor. It is usually cheaper for the same performance, and Java runs well on it.

### Ways to pay

| Option                    | Use when                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| On-demand                 | Unpredictable load, or short-term needs                                                     |
| Savings Plans or Reserved | Steady load; commit for 1 or 3 years for a large discount                                   |
| Spot                      | Work that can stop at any time; very cheap, but AWS can take it back with 2 minutes' notice |

Many teams do not manage EC2 directly. They run containers on **ECS** or **EKS**, or functions on **Lambda**, which still use EC2 underneath.

## S3

**S3** stores **objects**: files with a key, metadata and content. It is not a normal file system. Objects live in **buckets**.

- Very high durability: AWS designs it for 11 nines (99.999999999%) by storing copies across several AZs.
- **Strong read-after-write consistency** since December 2020. Old articles that say "eventual" are out of date.
- You pay for storage, requests and data sent out to the internet. Data out is often the surprise on the bill.

| Storage class       | Use                                             |
| ------------------- | ----------------------------------------------- |
| Standard            | Data read often                                 |
| Intelligent-Tiering | Unknown access patterns; AWS moves data for you |
| Standard-IA         | Data read rarely, but needed quickly            |
| Glacier classes     | Archives; slower and cheaper to read back       |

### Presigned URLs

A **presigned URL** lets a client upload or download one object directly, for a short time. The file does not pass through your servers.

```java
// AWS SDK for Java v2: a URL that allows one upload for 10 minutes
PutObjectRequest put = PutObjectRequest.builder()
    .bucket("acme-uploads")
    .key("users/42/avatar.png")
    .contentType("image/png")
    .build();

PresignedPutObjectRequest presigned = presigner.presignPutObject(r -> r
    .signatureDuration(Duration.ofMinutes(10))
    .putObjectRequest(put));

return presigned.url().toString();
```

### Other S3 features

- **Block Public Access** is on by default for new buckets. Keep it on.
- **Versioning** keeps old versions, so you can recover deleted or overwritten files.
- **Lifecycle rules** move old objects to cheaper classes, or delete them.
- **Encryption** at rest is on by default. Use KMS keys when you need control over the key.
- **Event notifications** can trigger a Lambda or a queue when an object is created.

## RDS

**RDS** is a managed relational database: Postgres, MySQL, MariaDB, Oracle or SQL Server. **Aurora** is AWS's own engine, compatible with Postgres or MySQL. AWS handles backups, patches and failover.

| Feature        | Multi-AZ                                | Read replica                             |
| -------------- | --------------------------------------- | ---------------------------------------- |
| Purpose        | High availability                       | More read capacity                       |
| Copy type      | Synchronous standby in another AZ       | Asynchronous copy                        |
| Takes traffic? | Standby: no (classic Multi-AZ)          | Yes, reads only                          |
| On failure     | Automatic failover, usually 1–2 minutes | Manual promotion; may lose recent writes |

- **Automated backups** allow point-in-time restore, up to 35 days back.
- **Aurora** separates storage from compute. Storage keeps six copies across three AZs, and failover is usually faster.
- Connect through a **connection pool**, and consider **RDS Proxy** for Lambda, which can open many connections quickly.

## Lambda

**Lambda** runs your function when an event happens. You do not manage servers, and you pay per request and per millisecond of run time.

```java
// A Lambda handler that processes a batch of SQS messages
public class OrderHandler implements RequestHandler<SQSEvent, Void> {
    @Override
    public Void handleRequest(SQSEvent event, Context context) {
        for (SQSEvent.SQSMessage message : event.getRecords()) {
            orders.process(message.getBody());   // must be idempotent
        }
        return null;
    }
}
```

| Limit            | Value                                                        |
| ---------------- | ------------------------------------------------------------ |
| Maximum run time | 15 minutes                                                   |
| Memory           | 128 MB to 10 GB; CPU grows with memory                       |
| Concurrency      | 1,000 per region by default; can be raised                   |
| Triggers         | API Gateway, SQS, S3, EventBridge, DynamoDB Streams and more |

### Cold starts

A **cold start** happens when Lambda must create a new environment for your function. Java cold starts can take seconds, because the JVM and the framework must start.

- **SnapStart** (Java, also Python and .NET) takes a snapshot after start-up and restores it. Cold starts become much shorter.
- **Provisioned concurrency** keeps environments warm, for a fixed cost.
- Keep the package small, and do heavy set-up once, outside the handler.

### When Lambda fits

| Good fit                                          | Poor fit                                             |
| ------------------------------------------------- | ---------------------------------------------------- |
| Events: files uploaded, queue messages, schedules | Jobs longer than 15 minutes                          |
| Traffic with big gaps or sudden spikes            | High, steady traffic: containers are usually cheaper |
| Glue code between AWS services                    | Latency-critical paths where cold starts hurt        |

## IAM

**IAM** controls **who** can do **what** on **which resource**. Most cloud security incidents come from IAM mistakes.

```mermaid
flowchart LR
  P["Principal: user or role"] --> Pol["Policy"]
  Pol --> A["Action: s3:GetObject"]
  Pol --> R["Resource: one bucket path"]
  Pol --> C["Condition: MFA, source VPC"]
```

| Concept | Meaning                                                              |
| ------- | -------------------------------------------------------------------- |
| User    | A long-lived identity. Avoid for apps.                               |
| Role    | An identity with **temporary** credentials. Use for services and CI. |
| Policy  | A JSON document that allows or denies actions on resources           |

```json
// Allow the orders service to read and write only its own S3 prefix
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::acme-uploads/orders/*"
    }
  ]
}
```

Best practices:

- **Least privilege:** only the actions and resources the app needs.
- **Roles, not access keys.** EC2, ECS, EKS and Lambda get temporary credentials from their role. CI uses OIDC.
- **People sign in through IAM Identity Center** with MFA, not with IAM users.
- An explicit **Deny** always wins over an Allow.
- Use **IAM Access Analyzer** to find unused or too-wide permissions, and **CloudTrail** to see who did what.

## VPC

A **VPC** is your private network in AWS. You split it into **subnets** in different AZs.

```mermaid
flowchart TB
  IGW["Internet gateway"] --> Pub["Public subnet: load balancer, NAT gateway"]
  Pub --> AppS["Private subnet: app"]
  AppS --> DataS["Private subnet: database"]
  AppS -.->|outbound only| NAT["NAT gateway"]
```

| Part           | Job                                                          |
| -------------- | ------------------------------------------------------------ |
| Public subnet  | Has a route to the internet gateway                          |
| Private subnet | No direct route in from the internet                         |
| NAT gateway    | Lets private resources call out to the internet              |
| Security group | A **stateful** firewall on each resource. Allow rules only.  |
| Network ACL    | A **stateless** firewall on a subnet. Allow and deny rules.  |
| VPC endpoint   | Reach AWS services, like S3, without going over the internet |

Use security groups that point to other security groups. For example, the database allows port 5432 only from the app's security group, not from an IP range.

## Other services to know

| Service                        | What it does                                    |
| ------------------------------ | ----------------------------------------------- |
| CloudFront                     | CDN and edge caching                            |
| Route 53                       | DNS with health checks                          |
| ALB / NLB                      | Layer 7 / Layer 4 load balancers                |
| ECS / EKS                      | Run containers: AWS's own / managed Kubernetes  |
| DynamoDB                       | Managed key-value and document database         |
| ElastiCache                    | Managed Redis-compatible (Valkey) or Memcached  |
| SQS / SNS / EventBridge        | Queues / pub-sub / event bus with routing rules |
| CloudWatch                     | Logs, metrics and alarms                        |
| Secrets Manager                | Stores secrets and rotates database passwords   |
| KMS                            | Manages encryption keys                         |
| CloudFormation, CDK, Terraform | Infrastructure as code                          |

## Cost awareness

Prices change, so know **what** costs money rather than the exact numbers:

- Data sent out to the internet, and between AZs or regions.
- NAT gateways: charged per hour and per GB processed. Use VPC endpoints for S3 and DynamoDB traffic.
- Idle resources: oversized instances, unused volumes, old snapshots.
- Logs: CloudWatch log storage grows quietly. Set retention periods.

Tag every resource with its team and service, so you can see who spends what.

## Common mistakes

- **Security groups open to `0.0.0.0/0`** on databases or admin ports.
- **Long-lived access keys** in code, laptops or CI secrets. Use roles and OIDC.
- **One AZ in production.** One data centre problem takes the service down.
- **Public S3 buckets** by mistake. Keep Block Public Access on.
- **IAM policies with `*` everywhere.** One leaked credential can do anything.
- **Clicking resources together in the console.** Use infrastructure as code for review, history and repeatability.
- **Ignoring Lambda concurrency limits.** A burst can throttle every function in the account.

## How to answer in the interview

_Q: When would you choose Lambda over containers on ECS?_
A: I choose Lambda for event-driven work with uneven traffic, like file processing, queue consumers or scheduled jobs. I pay only when it runs, and there are no servers to manage. For high, steady traffic, long connections or latency-critical APIs, containers are usually cheaper and more predictable. For Java on Lambda, I use SnapStart to reduce cold starts.

_Q: What is the difference between RDS Multi-AZ and a read replica?_
A: Multi-AZ is for availability: a synchronous standby in another AZ takes over automatically if the primary fails. A read replica is for scale: an asynchronous copy that serves read queries. A replica can be promoted, but it may miss the latest writes. In production I usually want Multi-AZ, and I add replicas only when reads need it.

_Q: How do you secure an S3 bucket?_
A: I keep Block Public Access on and give access only through IAM roles with least privilege. If users need files, I use presigned URLs that expire, or CloudFront in front of the bucket. Encryption at rest is on, and I turn on versioning for important data. CloudTrail and access logs show who reads and writes.

_Q: What is the difference between a security group and a network ACL?_
A: A security group is attached to a resource and is stateful, so reply traffic is allowed automatically. It has only allow rules. A network ACL is attached to a subnet, is stateless, and has both allow and deny rules. I use security groups for almost everything and keep NACLs simple.

_Q: How should an application get its AWS credentials?_
A: From an IAM role, never from access keys in code or config. On ECS, EKS, EC2 or Lambda, the SDK gets temporary credentials from the role automatically. In CI, I use OIDC so each run gets short-lived credentials. The role has only the permissions that one service needs.

_Q: How would you design a basic, highly available web app on AWS?_
A: CloudFront and an application load balancer sit in front, in public subnets across at least two AZs. The app runs as containers on ECS or EKS in private subnets, also across two or more AZs, with autoscaling. The database is RDS or Aurora with Multi-AZ, in private subnets, with automated backups. Secrets come from Secrets Manager, and everything is defined in infrastructure as code.

_Q: How do you keep AWS costs under control?_
A: I tag every resource by team and service, and review the cost reports regularly. Common savings are right-sizing instances, Savings Plans for steady load, and Graviton instances. I watch data transfer and NAT gateway costs, and use VPC endpoints for S3. I also set retention on logs and delete unused volumes and snapshots.

## Words to know

| Term                   | Meaning                                                         |
| ---------------------- | --------------------------------------------------------------- |
| Region                 | A geographic area with several data centres.                    |
| Availability zone      | A separate data centre (or group) inside a region.              |
| Instance               | One virtual machine on EC2.                                     |
| Object storage         | Storage for whole files, addressed by key, like S3.             |
| Presigned URL          | A temporary link that allows one S3 action without credentials. |
| Multi-AZ               | A synchronous standby database in another AZ.                   |
| Read replica           | An asynchronous database copy for reads.                        |
| Cold start             | The delay when Lambda creates a new environment.                |
| IAM role               | An identity with temporary credentials.                         |
| Least privilege        | Giving only the permissions that are really needed.             |
| Subnet                 | A slice of a VPC's IP range, in one AZ.                         |
| Security group         | A stateful firewall attached to a resource.                     |
| NAT gateway            | Lets private resources make outbound internet calls.            |
| Infrastructure as code | Defining cloud resources in files that you review and version.  |
