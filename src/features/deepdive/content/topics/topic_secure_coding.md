# Secure coding: input validation, output encoding, secret management, dependency scanning

## In one line

Secure coding means writing code that stays safe when input is wrong or malicious. Validate what comes in, encode what goes out, protect secrets, and keep dependencies up to date.

## Why interviewers ask this

- OWASP explains **what** goes wrong. Secure coding is **how** you prevent it in your daily code.
- Interviewers ask practical questions: "Where do you store the DB password?", "How do you validate this request?", "How do you handle a file upload safely?"
- Developers who think about security early save the company from expensive incidents.

## The defensive mindset

```mermaid
flowchart LR
  U["Untrusted: browser, mobile app, partners, files"] -->|trust boundary| API["Your API: validate here"]
  API --> S["Service logic"]
  S --> DB["Database"]
  S -->|encode output| U
```

- A **trust boundary** is where data comes from a source you do not control.
- Treat **all** input as untrusted: request bodies, headers, query parameters, cookies, files, and even data from partner APIs and message queues.
- Assume attackers call your API **directly**, without your front end. Front-end checks are for user experience, not for security.

## Input validation

### Allowlist over denylist

- **Allowlist**: define what is **allowed**, and reject everything else. Example: a country code must match `^[A-Z]{2}$`.
- **Denylist**: try to block known bad input, like `<script>`. Attackers always find a new form, so denylists fail.
- Always prefer allowlists.

### Validate at the boundary, on the server

```java
// Bean Validation on a request DTO: reject bad input at the edge
public record CreateUserRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Email @Size(max = 254) String email,
    @NotNull @Min(18) @Max(120) Integer age,
    @Pattern(regexp = "^[0-9]{10}$") String phone
) {}

@PostMapping("/users")
ResponseEntity<UserDto> create(@Valid @RequestBody CreateUserRequest request) { ... }
```

- Validate as soon as data enters your system, in the controller DTO.
- Check **type, length, format, range** and **required** fields.
- Also put a limit on the **request size** and on list sizes, so one request cannot use all your memory.
- Validate **business rules** in the service, like "the coupon is still active".

### Mass assignment

- If you bind a request directly to an entity, an attacker can send extra fields like `"role": "ADMIN"` or `"balance": 999999`.
- Always use a **request DTO** with only the fields a user may set. Then map it to the entity.

### Path traversal

```java
// Vulnerable: fileName = "../../etc/passwd"
Path file = baseDir.resolve(fileName);

// Safer: normalize, then check it is still inside baseDir.
Path file = baseDir.resolve(fileName).normalize();
if (!file.startsWith(baseDir)) throw new IllegalArgumentException("Invalid path");
```

### File uploads

- Limit the **file size**.
- Check the real file type from its content, not only the extension or the `Content-Type` header.
- Store files with a **new random name**, outside the web root, or in object storage like S3.
- Scan for malware if users share files with others.
- Never run or include uploaded files.

## Output encoding

- Validation alone is not enough. Data can come from older records, other systems, or a validation bug.
- **Encode output for the place where it is used**:

| Output context | Protection                                             |
| -------------- | ------------------------------------------------------ |
| HTML page      | HTML encoding. React and Thymeleaf do this by default  |
| SQL            | Parameterized queries (this is the "encoding" for SQL) |
| Shell command  | Avoid shells; pass arguments as a list                 |
| Logs           | Encode new lines, or use structured JSON logs          |
| JSON responses | Use a JSON library (Jackson); never build JSON by hand |

## Secret management

**Secrets** are passwords, API keys, tokens, private keys and connection strings.

### Where secrets belong

| Bad                              | Good                                                                    |
| -------------------------------- | ----------------------------------------------------------------------- |
| Hard-coded in Java code          | Environment variables injected at runtime                               |
| `application.yml` in Git         | A secret manager: Vault, AWS Secrets Manager, Azure Key Vault           |
| Shared in chat or email          | Kubernetes Secrets (ideally encrypted, or synced from a secret manager) |
| Same secret in every environment | Different secrets per environment                                       |

### Rules

- **Never commit secrets to Git.** Git history keeps them forever, even after you delete the file. If a secret is committed, **rotate it** immediately.
- Add secret scanning to CI and pre-commit hooks, with tools like **gitleaks** or GitHub secret scanning.
- **Never log secrets**, tokens or full card numbers. Mask them, like `card=****1234`.
- **Rotate secrets** regularly, and make rotation easy. Short-lived credentials are even better; for example, Vault can create a database password that expires after one hour.
- Give each service its own credentials with **least privilege**: a reporting service gets a read-only DB user.

## Dependency scanning

- Most of your running code comes from **open-source libraries**.
- Scan dependencies in every CI build: **OWASP Dependency-Check**, **Snyk**, **GitHub Dependabot**, and **Trivy** for container images.
- Keep a simple **patch policy**, for example:

| Severity | Fix within           |
| -------- | -------------------- |
| Critical | 24–72 hours          |
| High     | 1–2 weeks            |
| Medium   | Next planned release |
| Low      | When convenient      |

- Use small, trusted base images (like distroless or Alpine-based JRE images) to reduce the attack surface.
- Remove dependencies you do not use.

## Security checks in CI

| Tool type   | What it does                                     | Examples                           |
| ----------- | ------------------------------------------------ | ---------------------------------- |
| SAST        | Scans **source code** for unsafe patterns        | SonarQube, Semgrep, CodeQL         |
| SCA         | Scans **dependencies** for known vulnerabilities | Dependabot, Snyk, Dependency-Check |
| Secret scan | Finds secrets in code and Git history            | gitleaks, GitHub secret scanning   |
| DAST        | Attacks the **running app** from outside         | OWASP ZAP, Burp Suite              |

- This is called **shift left**: finding problems early, when they are cheap to fix.
- Review AI-generated code with the same care. AI assistants can suggest code with injection bugs or old, vulnerable libraries.

## Defensive coding patterns

### Fail closed

If a security check cannot complete, **deny** the request. Do not allow it by default in a `catch` block.

### Least privilege

Give users, services and database accounts only the permissions they need. The app's DB user does not need `DROP TABLE`.

### Safe error messages

Show users a generic message and a request ID. Keep stack traces and SQL errors in the server logs only.

### Idempotency for writes

Payment and order APIs should accept an **idempotency key**. Then retries and double clicks do not create double charges (see REST API Design).

### Rate limit sensitive endpoints

Login, OTP, password reset and search endpoints need rate limits. Otherwise attackers can brute-force them or overload the system.

### Constant-time comparison

```java
// Compare tokens or signatures without leaking timing information.
boolean valid = MessageDigest.isEqual(expected.getBytes(UTF_8), received.getBytes(UTF_8));
```

### Secure randomness

Use `SecureRandom` or `UUID.randomUUID()` for tokens and IDs, never `java.util.Random`.

### Security headers

Set them once, for example in Spring Security or the API gateway:

- `Strict-Transport-Security`: always use HTTPS.
- `Content-Security-Policy`: limit which scripts can run.
- `X-Content-Type-Options: nosniff`: stop the browser from guessing content types.

## Common mistakes

- **Trusting front-end validation** only.
- **Binding requests directly to entities**, which allows mass assignment.
- **Denylist validation** that attackers can bypass.
- **Secrets in Git or in logs.**
- **Not rotating a leaked secret**, only deleting it from the latest commit.
- **Detailed error messages** with stack traces for users.
- **Ignoring dependency alerts** for months.
- **One powerful DB user** shared by every service.

## How to answer in the interview

_Q: How do you validate input in a Spring Boot API?_
A: I validate at the boundary, using request DTOs with Bean Validation annotations like `@NotBlank`, `@Size` and `@Pattern`, and `@Valid` in the controller. I use allowlists, so I define what is allowed instead of trying to block bad input. I also limit request and list sizes. Business rules, like "is this coupon active", I check in the service layer.

_Q: Where do you store secrets like database passwords?_
A: Never in code or in Git. I inject them at runtime from a secret manager like Vault or AWS Secrets Manager, usually as environment variables or Kubernetes Secrets. Each environment and each service has its own credentials with least privilege. I also run secret scanning in CI, and if a secret ever leaks, I rotate it immediately.

_Q: Why is output encoding needed if you already validate input?_
A: Because validation can never be perfect, and data can come from many places, like old records or other systems. Output encoding makes data safe for the exact place where it is used, like HTML, SQL or logs. So even if bad data gets in, it is shown as text and not run as code. React encodes JSX output by default, and parameterized queries do the same job for SQL.

_Q: What is mass assignment, and how do you prevent it?_
A: Mass assignment happens when a framework binds all request fields to an object, including fields the user should not control, like `role` or `balance`. An attacker just adds those fields to the JSON. I prevent it by using request DTOs that contain only the fields a user is allowed to set. Then I map the DTO to the entity in my own code.

_Q: How do you keep dependencies secure?_
A: I scan dependencies in every CI build with tools like Dependabot, Snyk or OWASP Dependency-Check, and I scan container images with Trivy. The team follows a patch policy, for example critical issues fixed within a few days. I keep dependencies up to date in small steps, because big upgrades are risky. And I remove libraries we no longer use.

_Q: How do you handle file uploads safely?_
A: I limit the file size and check the real file type from its content, not just the extension. I store the file with a new random name, outside the web root, usually in object storage like S3. I never run uploaded files, and I scan them for malware if other users can download them. I also check the user's permission when serving the file back.

## Words to know

| Term            | Meaning                                                          |
| --------------- | ---------------------------------------------------------------- |
| Trust boundary  | Where data comes from a source you do not control.               |
| Allowlist       | Only listed values are accepted; everything else is rejected.    |
| Mass assignment | Attackers set fields they should not, through automatic binding. |
| Path traversal  | Using `../` to read files outside the allowed folder.            |
| Secret          | A password, key or token that must stay private.                 |
| Secret rotation | Replacing a secret with a new one.                               |
| SAST / DAST     | Scanning source code / testing the running app.                  |
| SCA             | Software Composition Analysis: scanning dependencies.            |
| Shift left      | Finding problems earlier in development.                         |
| Attack surface  | All the places where an attacker can try to get in.              |
| Least privilege | Only the minimum access needed.                                  |
