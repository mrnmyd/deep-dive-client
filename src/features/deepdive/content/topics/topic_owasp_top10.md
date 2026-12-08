# OWASP Top 10: XSS, CSRF, SQLi, IDOR, SSRF, broken auth, security misconfiguration

## In one line

The OWASP Top 10 is the standard list of the most critical web application security risks. The current edition is **OWASP Top 10:2025**.

## Why interviewers ask this

- Security is now part of every developer's job, not only the security team's.
- Interviewers ask you to explain attacks like SQL injection, XSS, CSRF and IDOR, and how you prevent them in Spring and React.
- Knowing the 2025 list (not the 2021 one) shows that you keep your knowledge current.

## The 10 risks (2025 edition)

| #   | Risk                                  | Simple meaning                                             | Change from 2021                             |
| --- | ------------------------------------- | ---------------------------------------------------------- | -------------------------------------------- |
| A01 | Broken Access Control                 | Users can do or see things they should not                 | Still #1. Now includes SSRF                  |
| A02 | Security Misconfiguration             | Unsafe settings, defaults, open admin pages                | Up from #5                                   |
| A03 | Software Supply Chain Failures        | Unsafe dependencies, build tools or pipelines              | **New** (wider than "vulnerable components") |
| A04 | Cryptographic Failures                | Weak or missing encryption, bad key handling               | Down from #2                                 |
| A05 | Injection                             | Untrusted input runs as code: SQLi, XSS, command injection | Down from #3                                 |
| A06 | Insecure Design                       | The design itself has no protection                        | Down from #4                                 |
| A07 | Authentication Failures               | Weak login, sessions or password handling                  | Same position                                |
| A08 | Software or Data Integrity Failures   | Trusting unsigned code, updates or serialized data         | Same position                                |
| A09 | Security Logging & Alerting Failures  | Attacks happen and nobody notices                          | Renamed ("alerting")                         |
| A10 | Mishandling of Exceptional Conditions | Errors that fail open, leak details or crash the system    | **New**                                      |

The 2025 list focuses more on **root causes**, like design, configuration and supply chain, not only on specific attacks.

## A01: Broken Access Control

### IDOR (Insecure Direct Object Reference)

```java
// Vulnerable: any logged-in user can read any order by changing the ID.
@GetMapping("/orders/{id}")
OrderDto get(@PathVariable long id) {
    return orderService.get(id);
}

// Fixed: check that the order belongs to the current user.
@GetMapping("/orders/{id}")
OrderDto get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return orderService.getForCustomer(id, jwt.getSubject());   // 404 if not theirs
}
```

- Checking "is the user logged in?" is not enough. Check "does this user **own** this object?".
- Return `404` instead of `403` when a user tries another user's object, so you do not confirm it exists.
- **Deny by default**: every endpoint needs an explicit rule.
- Never trust a role or user ID sent from the client. Take it from the verified token.

### SSRF (Server-Side Request Forgery)

- Your server fetches a URL that the user provides, for example "import image from URL".
- An attacker sends an internal URL, like `http://169.254.169.254/` (the cloud metadata service), or `http://localhost:8080/actuator`.
- Your server makes the request from **inside** your network, where it may get cloud credentials or internal data.

Prevention:

- Allow only specific domains (an **allowlist**). Block private IP ranges and `localhost`.
- Resolve the hostname and check the IP **before** the request, and do not follow redirects blindly.
- Use **IMDSv2** on AWS, which blocks simple SSRF access to metadata.

### CSRF (Cross-Site Request Forgery)

- A malicious site makes the user's browser send a request to your site, for example "transfer money". The browser adds your cookies automatically, so the request looks real.
- It is a risk only with **cookie-based** login. OWASP lists it under Broken Access Control.
- Prevention: CSRF tokens (Spring Security adds them by default), `SameSite` cookies, and never changing data with `GET`.
- APIs that use `Authorization: Bearer` tokens are not affected, because the browser does not add the token by itself. See the Spring Security topic.

## A02: Security Misconfiguration

- Default passwords, debug mode in production, open cloud storage buckets.
- Spring examples: all Actuator endpoints public (`/actuator/env`, `/actuator/heapdump`), stack traces in error responses, verbose `server.error.include-stacktrace=always`.
- Missing security headers: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`.
- CORS that allows every origin with credentials.

Prevention: secure defaults, the same hardened config in every environment, automated config checks, and removing unused features.

## A03: Software Supply Chain Failures

- Your app has hundreds of **dependencies**. One vulnerable or malicious library can compromise everything. Log4Shell (2021) is the famous example.
- Attacks also target the **build**: a fake package with a similar name (**typosquatting**), a hacked maintainer account, or an unsafe CI pipeline.

Prevention:

- Scan dependencies in CI: OWASP Dependency-Check, Snyk, GitHub Dependabot, Trivy for images.
- Keep dependencies updated, and remove unused ones.
- Pin versions and use lock files (`package-lock.json`).
- Create an **SBOM** (Software Bill of Materials), a list of everything in your build, so you can quickly check if you are affected by a new CVE.
- Protect the CI/CD pipeline: least-privilege tokens, protected branches, required reviews.

## A04: Cryptographic Failures

- Sending data over HTTP instead of HTTPS.
- Storing passwords with MD5 or SHA-256 instead of BCrypt or Argon2.
- Hard-coded or weak encryption keys; old algorithms like DES or ECB mode.
- See the Cryptography basics topic for details.

## A05: Injection

### SQL injection

```java
// Vulnerable: user input becomes part of the SQL.
String sql = "SELECT * FROM users WHERE email = '" + email + "'";
// email = "' OR '1'='1" returns every user.

// Fixed: a parameterized query. Input is always data, never SQL.
jdbcTemplate.query("SELECT * FROM users WHERE email = ?", mapper, email);
```

- Always use **parameterized queries**: `PreparedStatement`, JPA named parameters (`:email`), or Spring Data methods.
- String concatenation in JPQL or native queries is just as dangerous as in plain SQL.
- Column names and sort fields cannot be parameters. Check them against an **allowlist**.

### XSS (Cross-Site Scripting)

- An attacker stores or sends input like `<script>steal(document.cookie)</script>`, and your page shows it to other users. The script runs in their browser.

| Type      | How it works                                                         |
| --------- | -------------------------------------------------------------------- |
| Stored    | The script is saved, for example in a comment, and shown to everyone |
| Reflected | The script is in a URL parameter and shown back in the response      |
| DOM-based | Front-end JavaScript puts unsafe input into the page                 |

Prevention:

- **Encode output** for the context (HTML, attribute, JavaScript, URL).
- React escapes values in JSX by default. The danger is `dangerouslySetInnerHTML`. If you must render HTML, clean it with a sanitizer like **DOMPurify**.
- Add a **Content-Security-Policy** header that blocks inline scripts.
- Set cookies as `HttpOnly`, so scripts cannot read them.

### Other injections

- **Command injection**: user input in `Runtime.exec`. Avoid shell commands; pass arguments as a list.
- **Log injection**: user input with new lines can create fake log entries. Encode it, or use structured JSON logs.

## A06: Insecure Design

- The problem is in the **design**, so perfect code cannot fix it.
- Examples: no rate limit on login or OTP checks, a password reset with guessable tokens, a discount that can be applied many times.
- Prevention: **threat modeling** during design (ask "how could someone abuse this?"), rate limits, and security requirements for each feature.

## A07: Authentication Failures

- No protection against **credential stuffing** (trying leaked passwords from other sites) and brute force.
- Weak password rules, or no MFA for sensitive accounts.
- Session IDs in URLs, sessions that never expire, or not creating a new session ID after login (**session fixation**).

Prevention: rate limiting and lockout, MFA, BCrypt or Argon2, short session timeouts, and a new session ID after login. Spring Security handles most of this when configured correctly.

## A08: Software or Data Integrity Failures

- Trusting data or code without checking that it is genuine and unchanged.
- **Insecure deserialization**: Java deserialization of untrusted data can run attacker code. Never deserialize untrusted bytes with `ObjectInputStream`; use JSON with fixed types.
- Auto-updates or plugins downloaded without signature checks.
- Prevention: verify signatures, use checksums, and protect your CI/CD pipeline.

## A09: Security Logging & Alerting Failures

- If nobody sees an attack, it can continue for months.
- Log security events: logins (success and failure), access denied, password changes, admin actions.
- Logs alone are not enough. Set **alerts**, like "100 failed logins from one IP in 1 minute".
- Never log passwords, tokens or full card numbers.

## A10: Mishandling of Exceptional Conditions

This is new in 2025. It covers what your code does when something goes **wrong**.

- **Failing open**: when the auth service times out, the code allows the request. It must **fail closed** and deny.
- **Leaking details**: error responses with stack traces, SQL errors or internal hostnames.
- **Unhandled errors** that crash the app or leave data half-written, which attackers can trigger on purpose.
- **Missing limits on error paths**, like retry loops with no limit that overload the system.

```java
// Fail closed: if we cannot check the permission, deny.
boolean allowed;
try {
    allowed = permissionClient.check(userId, resource);
} catch (Exception e) {
    log.warn("Permission check failed, denying access", e);
    allowed = false;
}
```

Prevention: a global exception handler with safe messages, transactions so partial writes roll back, timeouts and retry limits, and tests for error paths.

## Defence in depth

```mermaid
flowchart LR
  WAF["WAF / rate limit"] --> GW["API gateway: auth"] --> App["App: validation + access checks"] --> DB["DB: least-privilege user"]
```

- Never rely on one control. If one layer fails, another one still protects you.
- Example: input validation **and** parameterized queries **and** a DB user that cannot drop tables.

## Common mistakes

- **Checking only login, not ownership.** This causes IDOR, the most common access control bug.
- **Building SQL with string concatenation**, even in JPQL or native queries.
- **Trusting client-side checks.** Anyone can call your API directly. Always check on the server.
- **Using `dangerouslySetInnerHTML` with user content** in React.
- **Never updating dependencies.**
- **Failing open on errors**, like allowing access when the auth check times out.
- **Stack traces in API responses.**

## How to answer in the interview

_Q: What is SQL injection, and how do you prevent it?_
A: SQL injection happens when user input becomes part of a SQL query, so an attacker can change the query itself. For example, they can make a login check always true. I prevent it with parameterized queries, so input is always treated as data. In Spring, that means `PreparedStatement`, JPA named parameters or Spring Data methods, never string concatenation. For things like sort columns that cannot be parameters, I use an allowlist.

_Q: What is IDOR?_
A: IDOR means a user can access another user's data just by changing an ID in the URL, like `/orders/42` to `/orders/43`. It happens when the API checks that the user is logged in, but not that they own the object. I prevent it by always checking ownership on the server, for example querying by order ID and customer ID together. I take the user ID from the verified token, never from the request.

_Q: How do you prevent XSS in a React and Spring app?_
A: React escapes values in JSX by default, which prevents most XSS. The risk is `dangerouslySetInnerHTML`, so if I must render user HTML, I clean it with DOMPurify first. I also add a Content-Security-Policy header to block inline scripts. And I keep auth cookies `HttpOnly`, so a script cannot read them even if XSS happens.

_Q: What is SSRF?_
A: SSRF is when an attacker makes my server send a request to a URL they choose. Because the request comes from inside my network, it can reach internal services or the cloud metadata endpoint and steal credentials. I prevent it with an allowlist of domains, by blocking private IP ranges, and by not following redirects blindly. In OWASP 2025, SSRF is part of Broken Access Control.

_Q: What is new in the OWASP Top 10 2025?_
A: Broken Access Control is still number one, and SSRF is now part of it. There are two new categories: Software Supply Chain Failures, about dependencies and build pipelines, and Mishandling of Exceptional Conditions, about errors that fail open or leak details. Security Misconfiguration also moved up to number two. In general, the list focuses more on root causes than on single attacks.

_Q: What does "fail closed" mean?_
A: Fail closed means that when a security check cannot complete, the system denies access. For example, if the permission service times out, the request is rejected, not allowed. Failing open is a common bug, because developers add a catch block that continues by default. OWASP 2025 covers this in Mishandling of Exceptional Conditions.

## Words to know

| Term                | Meaning                                                                |
| ------------------- | ---------------------------------------------------------------------- |
| Vulnerability       | A weakness an attacker can use.                                        |
| CVE                 | A public ID for a known vulnerability, like CVE-2021-44228.            |
| Parameterized query | SQL where input is passed separately, never mixed into the query.      |
| Output encoding     | Making special characters safe before showing them.                    |
| Allowlist           | A list of things that are allowed; everything else is blocked.         |
| Least privilege     | Give only the minimum access needed.                                   |
| Fail closed         | Deny access when a check cannot complete.                              |
| SBOM                | A list of all components and versions in your software.                |
| Credential stuffing | Trying leaked username/password pairs from other sites.                |
| Threat modeling     | Thinking about how an attacker could abuse a design.                   |
| Defence in depth    | Several layers of protection, so one failure is not fatal.             |
| CSP                 | Content-Security-Policy: a header that controls which scripts can run. |
