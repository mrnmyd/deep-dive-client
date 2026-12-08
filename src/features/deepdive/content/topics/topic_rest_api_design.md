# REST API design: resources, status codes, versioning, pagination, idempotency

## In one line

REST API design is about making APIs that are easy to use and safe to retry. They should also be possible to change later without breaking existing clients.

## Why interviewers ask this

- Full-stack and backend developers design and consume APIs every day.
- Interviewers ask practical questions: "PUT or PATCH?", "Which status code?", "How do you version this API?", "How do you avoid double payments?"
- Good answers show that you think about the client, about failures, and about future changes.

## Resources and URLs

In REST, the API is built around **resources** (things), and HTTP methods are the actions.

| Good                      | Bad                       | Why                                       |
| ------------------------- | ------------------------- | ----------------------------------------- |
| `GET /orders`             | `GET /getOrders`          | The method is the verb; the URL is a noun |
| `GET /orders/42`          | `GET /order?id=42`        | Use the ID in the path for one item       |
| `GET /customers/7/orders` | `GET /ordersOfCustomer/7` | Nesting shows the relationship            |
| `POST /orders/42/cancel`  | `GET /cancelOrder/42`     | Actions that change data never use GET    |

- Use **plural nouns** and **lowercase with hyphens**: `/payment-methods`.
- Keep nesting shallow, at most one level. `/customers/7/orders` is fine; `/customers/7/orders/42/items/3/notes` is too deep.
- For actions that do not fit CRUD, a sub-resource like `/orders/42/cancel` with `POST` is acceptable.

## HTTP methods

| Method   | Use                        | Safe | Idempotent |
| -------- | -------------------------- | ---- | ---------- |
| `GET`    | Read                       | Yes  | Yes        |
| `POST`   | Create, or run an action   | No   | **No**     |
| `PUT`    | Replace the whole resource | No   | Yes        |
| `PATCH`  | Change some fields         | No   | Not always |
| `DELETE` | Delete                     | No   | Yes        |

- **Safe** means the call does not change data.
- **Idempotent** means calling it once or ten times has the same final result. This matters because networks fail and clients **retry**.
- `PUT` replaces the whole resource, so missing fields become empty. `PATCH` changes only the fields you send.

## Status codes

| Code  | Meaning               | Example                                                       |
| ----- | --------------------- | ------------------------------------------------------------- |
| `200` | OK                    | `GET` succeeded                                               |
| `201` | Created               | `POST` created a resource. Add a `Location` header            |
| `202` | Accepted              | Long job started; check status later                          |
| `204` | No Content            | `DELETE` succeeded, nothing to return                         |
| `304` | Not Modified          | Client's cached copy is still valid (ETag)                    |
| `400` | Bad Request           | Invalid JSON or invalid field values                          |
| `401` | Unauthorized          | Not logged in, or bad token                                   |
| `403` | Forbidden             | Logged in, but not allowed                                    |
| `404` | Not Found             | Resource does not exist (or the user must not know it exists) |
| `409` | Conflict              | Version conflict, duplicate, wrong state                      |
| `422` | Unprocessable Content | Valid JSON, but breaks a business rule                        |
| `429` | Too Many Requests     | Rate limit hit. Add `Retry-After`                             |
| `500` | Internal Server Error | Bug on the server                                             |
| `503` | Service Unavailable   | Overloaded or down for maintenance                            |

- Never return `200` with `{"error": ...}` in the body. Clients, proxies and monitoring rely on the status code.
- **4xx** means the client must change the request. **5xx** means the server failed, and a retry may work.

## Request and response design

- Use **DTOs** (request and response classes), not JPA entities. Entities expose internal fields and can cause lazy-loading errors during JSON serialization.
- Use one naming style for JSON fields everywhere, usually `camelCase`.
- Use **ISO-8601** dates in UTC: `2026-12-08T06:30:00Z`.
- Send money as a decimal string or as minor units (paise, cents), never as a floating-point number.
- Validate input with Bean Validation (`@Valid`, `@NotBlank`, `@Size`) and return all field errors at once.

### Consistent error format

Use one error shape for the whole API. Spring supports the standard **Problem Details** format (RFC 9457) with `ProblemDetail`.

```jsonc
// A Problem Details (RFC 9457) error response
{
  "type": "https://api.example.com/errors/insufficient-funds",
  "title": "Insufficient funds",
  "status": 422,
  "detail": "Balance is 120.00, but the payment needs 150.00.",
  "instance": "/payments/9f1c",
}
```

- Never send stack traces or SQL errors to the client. Log them on the server with a request ID, and return the ID.

## Pagination, filtering and sorting

### Offset pagination

`GET /orders?page=3&size=20&sort=createdAt,desc`

- Simple, and the client can jump to any page.
- Slow on large tables, because the database still scans the skipped rows (`OFFSET 10000`).
- Rows can be skipped or repeated if data changes between pages.

### Cursor (keyset) pagination

`GET /orders?limit=20&after=eyJpZCI6MTAyNH0`

- The cursor encodes the last item seen, for example its ID and timestamp. The query uses `WHERE id < :lastId ORDER BY id DESC LIMIT 20`.
- Fast at any depth, and stable when new rows are added.
- The client cannot jump to page 50. This is fine for feeds and infinite scroll.

### Rules

- Always have a **default page size** and a **maximum** page size. Never return a whole table.
- Filtering with query parameters: `GET /orders?status=PAID&from=2026-01-01`.
- Return paging info in the response: items, next cursor or total pages.

## Idempotency

The problem: a client sends `POST /payments`, the network times out, and the client retries. Without protection, the customer pays **twice**.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant D as DB
  C->>A: POST /payments (Idempotency-Key: abc-123)
  A->>D: key abc-123 seen? No. Save key + process payment
  A--xC: response lost (timeout)
  C->>A: retry POST /payments (Idempotency-Key: abc-123)
  A->>D: key abc-123 seen? Yes
  A-->>C: return the saved first response
```

- The client creates a unique **`Idempotency-Key`** (a UUID) per operation and sends the same key on every retry.
- The server stores the key with the result. On a repeat, it returns the stored result and does not run the action again.
- Use a **unique constraint** on the key, so two parallel retries cannot both run.
- Keep keys for a limited time, for example 24 hours.
- Stripe and most payment APIs work like this.

## Versioning

You need versioning when you must make a **breaking change**.

| Strategy        | Example                                | Notes                                     |
| --------------- | -------------------------------------- | ----------------------------------------- |
| URI path        | `/v1/orders`, `/v2/orders`             | Most common. Very clear and easy to route |
| Header          | `API-Version: 2`                       | Clean URLs; harder to test in a browser   |
| Media type      | `Accept: application/vnd.shop.v2+json` | Very RESTful; less common                 |
| Query parameter | `/orders?version=2`                    | Simple; easy to forget                    |

- **Spring Framework 7** (Spring Boot 4) has built-in API versioning. You configure the strategy once (path, header, query or media type), then set `version` on the mapping, for example `@GetMapping(path = "/orders", version = "2")`.
- Support old versions for a clear time, and announce the end date (for example with a `Deprecation` or `Sunset` header).

### Breaking vs non-breaking changes

| Non-breaking (no new version needed)                    | Breaking (needs a new version)      |
| ------------------------------------------------------- | ----------------------------------- |
| Add a new endpoint                                      | Remove or rename a field            |
| Add an **optional** request field                       | Make an optional field required     |
| Add a new response field                                | Change a field's type or meaning    |
| Add a new enum value (if clients ignore unknown values) | Change status codes or error format |

- Clients should be **tolerant readers**: ignore fields they do not know.
- The best versioning strategy is to avoid breaking changes as long as possible.

## Caching

- `Cache-Control: max-age=60` lets clients and CDNs reuse a response for 60 seconds.
- An **ETag** is a version tag of the response. The client sends `If-None-Match: "v7"`. If nothing changed, the server returns `304 Not Modified` with no body.
- ETags also prevent lost updates: `PUT` with `If-Match: "v7"` fails with `412 Precondition Failed` if someone else changed the resource first.

## Long-running operations

- Do not keep an HTTP request open for minutes.
- Return `202 Accepted` with a status URL: `Location: /exports/77`.
- The client polls `GET /exports/77` until it is `DONE`, or the server sends a webhook.

## Documentation

- Describe the API with **OpenAPI**. In Spring Boot, `springdoc-openapi` generates it from your controllers.
- Teams can then generate client code and run contract tests from the same file.

## Common mistakes

- **Verbs in URLs**, like `/createOrder`.
- **`200 OK` for errors**, with the error only in the body.
- **Returning JPA entities directly.** They leak internal fields and can trigger lazy loading.
- **No pagination limits.** One request can load the whole table.
- **Non-idempotent payment or order endpoints.** A retry creates duplicates.
- **Breaking changes without a new version.** Mobile apps in the field break and cannot update quickly.
- **Stack traces in error responses.** They leak internal details to attackers.

## How to answer in the interview

_Q: What is the difference between PUT and PATCH?_
A: `PUT` replaces the whole resource, so the client sends the full object, and missing fields become empty. `PATCH` changes only the fields that are sent. `PUT` is idempotent, because sending the same full object again gives the same result. I use `PATCH` for small updates like changing a user's phone number.

_Q: What does idempotent mean, and why does it matter?_
A: An idempotent operation has the same final result whether it runs once or many times. It matters because networks fail and clients retry, so the server may receive the same request twice. `GET`, `PUT` and `DELETE` are idempotent, but `POST` is not. For a `POST` like a payment, I make it safe with an idempotency key that the server stores and checks.

_Q: How would you stop a customer from being charged twice?_
A: The client sends a unique `Idempotency-Key` header with the payment request and reuses it on every retry. The server stores the key with the result, with a unique constraint in the database. If the same key comes again, the server returns the saved result instead of charging again. The unique constraint also handles two retries arriving at the same time.

_Q: How do you version a REST API?_
A: I use URI versioning like `/v1/orders` because it is clear and easy to route, but header versioning also works. More importantly, I avoid breaking changes: adding optional fields or new endpoints does not need a new version. I create `v2` only for real breaking changes, like removing a field. Then I support `v1` for a fixed time and tell clients the end date.

_Q: Offset or cursor pagination?_
A: Offset pagination is simple and lets users jump to any page, so it is fine for admin tables. But it gets slow on large tables, because the database scans all skipped rows, and data changes can cause duplicates between pages. Cursor pagination uses the last seen ID, so it stays fast at any depth. I use it for feeds, infinite scroll and large datasets.

_Q: When do you return 400, 409 and 422?_
A: I return 400 when the request itself is invalid, like broken JSON or a missing required field. I return 409 when the request conflicts with the current state, like a version conflict or a duplicate. I return 422 when the request is valid but breaks a business rule, like not enough balance. The important thing is to be consistent and use one error format, like Problem Details.

## Words to know

| Term            | Meaning                                                            |
| --------------- | ------------------------------------------------------------------ |
| Resource        | A thing the API exposes, like an order or a user.                  |
| Safe method     | A method that does not change data, like `GET`.                    |
| Idempotent      | Running it many times gives the same result as running it once.    |
| Idempotency key | A unique ID the client sends so the server can detect retries.     |
| Breaking change | A change that makes existing clients fail.                         |
| Tolerant reader | A client that ignores fields it does not know.                     |
| Cursor          | A marker for the last item seen, used to get the next page.        |
| ETag            | A version tag of a response, used for caching and conflict checks. |
| Problem Details | The standard JSON error format (RFC 9457).                         |
| OpenAPI         | A standard file format that describes a REST API.                  |
| DTO             | Data Transfer Object: a simple class for request or response data. |
