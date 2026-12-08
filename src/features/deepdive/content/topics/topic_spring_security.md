# Spring Security: filter chain, AuthenticationManager, JWT, OAuth2, CSRF, CORS

## In one line

Spring Security protects your app with a chain of servlet filters. It checks **who** the user is (authentication) and **what** they are allowed to do (authorization).

## Why interviewers ask this

- Every real API needs login and access control, and security bugs are expensive.
- JWT, OAuth2, CSRF and CORS are some of the most confused topics, so interviewers use them to test real understanding.
- They want to know if you can secure a REST API correctly, not just copy a config from the internet.

## Authentication vs authorization

| Term           | Question it answers         | Failure response   |
| -------------- | --------------------------- | ------------------ |
| Authentication | Who are you?                | `401 Unauthorized` |
| Authorization  | What are you allowed to do? | `403 Forbidden`    |

## The filter chain

```mermaid
flowchart LR
  Req["HTTP request"] --> DFP["DelegatingFilterProxy"]
  DFP --> FCP["FilterChainProxy"]
  FCP --> SFC["SecurityFilterChain"]
  SFC --> F1["CORS filter"] --> F2["CSRF filter"] --> F3["Authentication filter (JWT / login)"]
  F3 --> F4["Exception translation"] --> F5["Authorization filter"]
  F5 --> App["Your controller"]
```

- Spring Security is a list of **servlet filters** that run **before** your controller.
- `DelegatingFilterProxy` connects the servlet container to Spring. It hands the request to `FilterChainProxy`.
- `FilterChainProxy` picks the matching `SecurityFilterChain`. You can have several chains, for example one for `/api/**` and one for `/admin/**`.
- If a filter rejects the request, your controller never runs.

### Configuration (Spring Security 6 and 7)

```java
// Spring Security 6+/7 setup with a SecurityFilterChain bean
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
class SecurityConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .securityMatcher("/api/**")
            .csrf(csrf -> csrf.disable())              // stateless token API, see CSRF section
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/public/**").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
        return http.build();
    }
}
```

- The old `WebSecurityConfigurerAdapter` was removed in Spring Security 6. Now you define a `SecurityFilterChain` bean.
- Spring Security 7 (with Spring Boot 4) supports only the **lambda style** shown above. The old `.and()` chaining is gone.
- Rules are checked **in order**, so put specific paths before `anyRequest()`.

## Authentication

```mermaid
flowchart LR
  Filter["Auth filter"] --> AM["AuthenticationManager (ProviderManager)"]
  AM --> AP["AuthenticationProvider (DaoAuthenticationProvider)"]
  AP --> UDS["UserDetailsService: load user"]
  AP --> PE["PasswordEncoder: check password"]
  AP -->|success| SC["SecurityContextHolder stores the user"]
```

1. A filter reads the credentials, like username and password, or a token.
2. It passes them to the **`AuthenticationManager`**. The usual one is `ProviderManager`.
3. `ProviderManager` asks each **`AuthenticationProvider`** if it can handle this type of credential.
4. `DaoAuthenticationProvider` loads the user with your **`UserDetailsService`** and checks the password with the **`PasswordEncoder`**.
5. On success, the authenticated user is stored in the **`SecurityContextHolder`**. Your code can read it later.

### Password storage

- Never store plain passwords. Store a **slow, salted hash**.
- Use `BCryptPasswordEncoder`, or Argon2 or SCrypt.
- `PasswordEncoderFactories.createDelegatingPasswordEncoder()` stores a prefix like `{bcrypt}`, so you can move to a stronger algorithm later.

### `SecurityContextHolder`

- By default, it stores the context in a `ThreadLocal`, so it belongs to the current request thread.
- If you start async work, the context does not follow automatically. Use `DelegatingSecurityContextExecutor` or similar helpers.

## Sessions vs tokens

| Approach       | How it works                                     | Good for                              |
| -------------- | ------------------------------------------------ | ------------------------------------- |
| Server session | Server keeps the session; browser sends a cookie | Server-rendered web apps              |
| Token (JWT)    | Client sends a signed token on every request     | REST APIs, mobile apps, microservices |

- Sessions are easy to revoke (delete the session), but they need shared storage when you have many servers, for example Redis.
- JWTs are **stateless**: any server can check them without a database lookup. But they are hard to revoke before they expire.

## JWT

A **JWT (JSON Web Token)** has three Base64URL parts: `header.payload.signature`.

```text
header:    {"alg": "RS256", "typ": "JWT"}
payload:   {"sub": "user-42", "roles": ["USER"], "exp": 1767225600}
signature: RS256(header + "." + payload, private key)
```

- The payload is **encoded, not encrypted**. Anyone can read it. Never put secrets in it.
- The **signature** proves the token was created by the issuer and was not changed.

### Signing algorithms

| Algorithm     | Key type                             | Use when                                                  |
| ------------- | ------------------------------------ | --------------------------------------------------------- |
| HS256         | One shared secret                    | One service creates and checks the token                  |
| RS256 / ES256 | Private key signs, public key checks | Many services check tokens. They only need the public key |

### What the server must check

- The signature is valid.
- `exp` (expiry) is in the future.
- `iss` (issuer) and `aud` (audience) are the expected values.
- The algorithm is the expected one. Never accept `alg: none`.

### Revocation and refresh tokens

- A JWT stays valid until `exp`, even if the user logs out.
- So keep **access tokens short-lived** (for example 5–15 minutes).
- Use a longer-lived **refresh token** to get new access tokens. Store refresh tokens on the server so you can revoke them.

### Where to store tokens in the browser

- `localStorage` is readable by any JavaScript, so an **XSS** bug can steal the token.
- An **`HttpOnly`, `Secure`, `SameSite` cookie** cannot be read by JavaScript. But cookies bring back CSRF risk, so you need CSRF protection.

## OAuth2 and OpenID Connect

**OAuth2** lets a user give an app limited access to their data, without sharing their password. **OpenID Connect (OIDC)** adds login on top of OAuth2 with an **ID token**.

### The roles

- **Resource owner**: the user.
- **Client**: the app that wants access.
- **Authorization server**: issues tokens. Examples: Keycloak, Okta, Auth0, Google.
- **Resource server**: your API, which checks the token.

### Authorization Code flow with PKCE

```mermaid
sequenceDiagram
  participant U as User browser
  participant C as Client app
  participant A as Authorization server
  participant R as Resource server (API)
  C->>U: redirect to login (with code_challenge)
  U->>A: login + consent
  A->>U: redirect back with a one-time code
  U->>C: code
  C->>A: exchange code + code_verifier
  A->>C: access token (+ ID token, refresh token)
  C->>R: API call with Bearer token
  R->>R: check token signature and claims
```

- **PKCE** stops an attacker who steals the code from using it, because they do not have the `code_verifier`.
- Use this flow for web apps, SPAs and mobile apps.

### Other flows

- **Client Credentials**: service-to-service calls with no user. The service uses its own client ID and secret.
- The **Implicit** and **Password** flows are deprecated. Do not use them.

### In Spring

- Your API as a **resource server**: `oauth2ResourceServer(o -> o.jwt(...))` plus the issuer URL in config. Spring downloads the public keys and checks tokens.
- Your app as a **login client**: `oauth2Login()`.

## CSRF

**CSRF (Cross-Site Request Forgery)**: a malicious site makes the user's browser send a request to your site. The browser adds your cookies automatically, so the request looks real.

- CSRF is a risk only when the browser sends credentials **automatically**, which means **cookie-based** login.
- Protection: Spring adds a **CSRF token**. Each state-changing request must send it in a header or form field. The attacker's site cannot read it.
- `SameSite=Lax` or `Strict` cookies also block most cross-site requests.
- For a **stateless API with `Authorization: Bearer` tokens**, the browser does not add the token automatically, so you can disable CSRF.

## CORS

**CORS (Cross-Origin Resource Sharing)** decides which other **origins** (scheme + domain + port) can call your API from a browser.

- Browsers block cross-origin responses by default. This is the **same-origin policy**.
- For non-simple requests (for example `PUT`, or a JSON body, or custom headers), the browser first sends an **`OPTIONS` preflight** request.
- Your server answers with headers like `Access-Control-Allow-Origin`. Then the browser decides.

```java
// CORS: allow one front-end origin for the API paths
@Bean
CorsConfigurationSource corsConfigurationSource() {
    var config = new CorsConfiguration();
    config.setAllowedOrigins(List.of("https://app.example.com"));
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    config.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    var source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", config);
    return source;
}
```

- **CORS is enforced by the browser**, not by your server. `curl` or another server can still call your API. CORS is not authentication.
- Never use `*` for allowed origins together with credentials.

## Method-level security

```java
// Method-level security: admins, or users reading their own profile
@PreAuthorize("hasRole('ADMIN') or #userId == authentication.name")
public UserProfile getProfile(String userId) { ... }
```

- Turn it on with `@EnableMethodSecurity`.
- `@PreAuthorize` checks before the method runs. `@PostAuthorize` checks the returned value.
- It works through proxies, so the self-invocation trap from the Core Spring topic applies here too.
- Use it for **object-level checks**, like "users can only read their own orders". This prevents **IDOR** bugs.

## Common mistakes

- **Disabling CSRF in an app that uses session cookies.** CSRF is only safe to disable for stateless token APIs.
- **Putting sensitive data in a JWT payload.** Anyone can decode it.
- **Long-lived JWTs with no refresh or revoke plan.** A stolen token works until it expires.
- **Thinking CORS protects the API.** It only controls browsers.
- **`allowedOrigins("*")` with credentials.** Browsers reject it, and it is unsafe.
- **Checking only roles, not ownership.** A user with role `USER` can read another user's data by changing an ID.
- **Storing passwords with fast hashes like SHA-256 or MD5.** Use BCrypt or Argon2.

## How to answer in the interview

_Q: How does Spring Security process a request?_
A: Spring Security is a chain of servlet filters that run before the controller. `DelegatingFilterProxy` hands the request to `FilterChainProxy`, which picks the matching `SecurityFilterChain`. An authentication filter reads the credentials or token, and the `AuthenticationManager` checks them. Then the authorization filter checks the rules, and only then the controller runs.

_Q: What is the difference between authentication and authorization?_
A: Authentication checks who the user is, for example with a password or a token. Authorization checks what that user is allowed to do. If authentication fails, the API returns 401. If the user is known but not allowed, it returns 403.

_Q: How does JWT authentication work, and what are its trade-offs?_
A: After login, the server gives the client a signed JWT, and the client sends it in the `Authorization` header on every request. The server checks the signature and expiry, so it does not need a session store. The trade-off is revocation: a JWT stays valid until it expires. So I keep access tokens short-lived and use refresh tokens that the server can revoke.

_Q: When do you need CSRF protection?_
A: I need it when the browser sends credentials automatically, which means cookie-based login. In that case, a malicious site can trigger requests with the user's cookies. For a stateless API that uses bearer tokens in the `Authorization` header, the browser does not add the token by itself, so CSRF protection can be disabled. If I store tokens in cookies, I need CSRF protection again.

_Q: What is CORS, and does it protect your API?_
A: CORS is a browser rule that controls which other origins can call my API from JavaScript. For many requests, the browser first sends an `OPTIONS` preflight, and my server answers with the allowed origins and methods. It does not protect the API itself, because tools like `curl` ignore CORS. Real protection comes from authentication and authorization.

_Q: Explain the OAuth2 Authorization Code flow with PKCE._
A: The client redirects the user to the authorization server to log in. After login, the server sends back a one-time code. The client exchanges that code, plus a secret `code_verifier`, for an access token. PKCE makes sure that someone who steals the code cannot use it. For service-to-service calls without a user, I use the Client Credentials flow instead.

## Words to know

| Term           | Meaning                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| Authentication | Checking who the user is.                                                      |
| Authorization  | Checking what the user is allowed to do.                                       |
| Filter chain   | The list of security filters that run before the controller.                   |
| Principal      | The currently logged-in user.                                                  |
| Stateless      | The server keeps no session; every request carries its own proof.              |
| JWT            | A signed token with user claims, readable by anyone.                           |
| Claim          | A piece of data inside a JWT, like `sub` or `exp`.                             |
| Refresh token  | A long-lived token used to get new access tokens.                              |
| PKCE           | An OAuth2 extension that protects the authorization code.                      |
| Origin         | Scheme + domain + port, like `https://app.example.com`.                        |
| Preflight      | The `OPTIONS` request a browser sends before some cross-origin calls.          |
| IDOR           | Insecure Direct Object Reference: reading other users' data by changing an ID. |
