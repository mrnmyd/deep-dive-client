# Communication: REST vs GraphQL, gRPC, WebSockets, message queues

## In one line

This topic is about how clients and services talk to each other. You choose between REST, GraphQL, gRPC, WebSockets, SSE and message queues, based on who calls whom and how fast the answer must come.

## Why interviewers ask this

- Every design has arrows between boxes. The interviewer wants to know what each arrow is, and why.
- Choosing sync calls everywhere leads to slow chains and failures that spread. Seniors know when to use a queue.
- They check that you know the costs, not just the features: caching, debugging, connection state and retries.

## Choosing a style

```mermaid
flowchart TD
  Start{"Who is talking?"} -->|browser or mobile app| Q1{"Needs live updates?"}
  Q1 -->|no| Q2{"Many screens need different data shapes?"}
  Q2 -->|no| REST["REST + JSON"]
  Q2 -->|yes| GQL["GraphQL"]
  Q1 -->|server to client only| SSE["SSE"]
  Q1 -->|both directions| WS["WebSockets"]
  Start -->|service to service| Q3{"Caller needs the answer now?"}
  Q3 -->|yes| GRPC["gRPC or REST"]
  Q3 -->|no| MQ["Message queue"]
```

| Style         | Best for                                            |
| ------------- | --------------------------------------------------- |
| REST          | Public APIs, CRUD, responses you want to cache      |
| GraphQL       | Many clients that need different shapes of the data |
| gRPC          | Internal service calls, low latency, streaming      |
| SSE           | Server pushes updates to the browser                |
| WebSockets    | Both sides send messages at any time, like chat     |
| Message queue | Work that can happen later, decoupled services      |

## Sync and async

- **Synchronous (sync):** the caller sends a request and waits for the answer. REST, GraphQL and gRPC are sync.
- **Asynchronous (async):** the caller sends a message and moves on. A queue delivers it later.

Sync is simple, but the caller depends on the other service being up and fast. If service A calls B, and B calls C, the slowest one sets the latency for all. Async removes this link, but the result is not ready right away.

A good rule for design rounds: use sync when the user waits for the answer. Use async for side effects, like emails, search indexing and analytics.

## REST

**REST** uses HTTP as it was designed. Each **resource** has a URL. The HTTP method says what to do, and the status code says what happened.

```text
GET    /users/42          -> 200 and the user
POST   /users             -> 201 and Location: /users/43
PATCH  /users/42          -> 200 and the updated user
DELETE /users/42          -> 204
GET    /users/42/orders   -> 200 and a list of orders
```

| Strength                                  | Weakness                                     |
| ----------------------------------------- | -------------------------------------------- |
| HTTP caching works (CDN, browser)         | One screen may need many calls               |
| Easy to debug with curl and browser tools | Responses may hold more data than needed     |
| Every language and tool supports it       | Changing the response shape needs versioning |

The REST API design topic covers URLs, status codes, paging and versioning in detail.

## GraphQL

**GraphQL** has one endpoint, usually `/graphql`. The client sends a **query** that lists exactly the fields it needs. The server returns JSON in the same shape.

```graphql
# One request returns the user and their last 5 orders
query {
  user(id: 42) {
    name
    recentOrders(limit: 5) {
      id
      total
    }
  }
}
```

The server has a **resolver** for each field. A resolver is a function that loads that field's data.

| Strength                                | Weakness                                     |
| --------------------------------------- | -------------------------------------------- |
| No extra or missing fields              | Normal HTTP caching does not work (all POST) |
| One request can replace many REST calls | One deep query can be very expensive         |
| A typed schema, with good tools         | Access checks are needed on each field       |

### Risks to plan for

- **N+1 queries:** 100 users, each loading orders, become 1 + 100 database queries. **DataLoader** collects the 100 calls into one batch query.
- **Expensive queries:** limit the query depth and give each field a cost. Reject queries above a cost limit.
- **Caching:** use **persisted queries**. The client sends a known query id with GET, so a CDN can cache it.

GraphQL works best when one team owns both the app and the API. For a public API with many unknown users, REST is usually easier.

## gRPC

**gRPC** is an RPC framework. You define services and messages in **Protocol Buffers** (protobuf), and the tool generates client and server code. It runs on HTTP/2.

```protobuf
// A unary call and a server-streaming call
syntax = "proto3";

service UserService {
  rpc GetUser (GetUserRequest) returns (User);
  rpc WatchUser (GetUserRequest) returns (stream UserEvent);
}

message GetUserRequest { string id = 1; }
message User {
  string id = 1;
  string name = 2;
}
```

Why it is fast:

- Protobuf is a compact binary format. It is smaller than JSON and faster to parse.
- HTTP/2 sends many calls over one connection, so there is no new connection per call.
- The generated code is typed, so many mistakes show up at compile time.

Four call types:

- **Unary:** one request, one response.
- **Server streaming:** one request, many responses.
- **Client streaming:** many requests, one response.
- **Bidirectional streaming:** both sides send messages freely.

### Trade-offs

- Browsers cannot call gRPC directly. You need **gRPC-Web** or Connect, through a proxy like Envoy.
- Binary messages are harder to read when you debug.
- Field numbers are the contract. Never reuse or change a field number. Add new fields with new numbers.

## SSE and WebSockets

### SSE

**SSE (Server-Sent Events)** is a normal HTTP response that never ends. The server keeps writing events to it.

- It only goes from server to client.
- The browser's `EventSource` reconnects by itself and can resume from the last event id.
- It works through most proxies, because it is plain HTTP.
- Good for notifications, live scores, progress bars and streamed AI answers.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  B->>S: GET /events (Accept text/event-stream)
  S-->>B: 200, stream stays open
  S-->>B: event: order-shipped
  S-->>B: event: new-message
```

### WebSockets

A **WebSocket** starts as HTTP and then upgrades to a two-way connection. Both sides can send text or binary messages at any time.

| Point     | SSE                  | WebSockets                  |
| --------- | -------------------- | --------------------------- |
| Direction | Server to client     | Both ways                   |
| Data      | Text                 | Text and binary             |
| Reconnect | Built in             | You write it                |
| Proxies   | Works as plain HTTP  | May need extra setup        |
| Good for  | Feeds, notifications | Chat, games, shared editing |

### The cost of open connections

- Each user holds a connection open on one server. So that server must know how to reach the user.
- To send a message to a user on another server, servers share events through Redis pub/sub or Kafka.
- On a deploy, every connection on that server drops. Clients must reconnect with a random delay, so they do not all return at once.

## Message queues

A **message queue** sits between a **producer** (the sender) and a **consumer** (the receiver). The producer does not wait. The consumer works at its own speed, and messages wait in the queue if it is slow or down.

```mermaid
flowchart LR
  P["Order service"] --> Q["Queue or topic"]
  Q --> C1["Email service"]
  Q --> C2["Search indexer"]
  Q --> C3["Analytics"]
```

| Broker        | Strength                                    | Weakness                             |
| ------------- | ------------------------------------------- | ------------------------------------ |
| Kafka         | Very high throughput, keeps history, replay | More to run and learn                |
| RabbitMQ      | Flexible routing, ack per message           | Lower throughput than Kafka          |
| SQS / Pub/Sub | Fully managed, simple                       | Tied to one cloud                    |
| NATS          | Very fast and light                         | Needs JetStream for durable messages |
| Redis Streams | Easy if you already run Redis               | Limited by memory                    |

The Kafka and messaging topic covers partitions, consumer groups and delivery guarantees in detail.

### Delivery guarantees

| Guarantee     | Meaning                         | Note                                     |
| ------------- | ------------------------------- | ---------------------------------------- |
| At-most-once  | Delivered 0 or 1 times          | Messages can be lost                     |
| At-least-once | Delivered 1 or more times       | The usual default; expect duplicates     |
| Exactly-once  | The effect happens exactly once | In practice: at-least-once + idempotency |

So every consumer must be **idempotent**: handling the same message twice gives the same result as handling it once.

## Common mistakes

- **WebSockets when SSE is enough.** If only the server sends updates, SSE is simpler to run.
- **GraphQL with no query limits.** One deep query can overload the database.
- **Long chains of sync calls.** One slow service makes every caller slow. Move side effects to a queue.
- **No timeouts on calls.** A call with no timeout can hold a thread forever. Set one on every outgoing call.
- **Consumers that are not idempotent.** A retry sends two emails or charges twice.
- **Changing protobuf field numbers.** Old clients then read the wrong field.

## How to answer in the interview

_Q: When would you choose GraphQL over REST?_
A: I choose GraphQL when several clients, like web and mobile, need different shapes of the same data. One query can replace many REST calls, and the client gets only the fields it needs. The cost is more work on the server: DataLoader for N+1, query cost limits and per-field access checks. For a public API with unknown users, I stay with REST.

_Q: Why is gRPC a good fit for service-to-service calls?_
A: Protobuf is a small binary format, so messages are smaller and faster to parse than JSON. HTTP/2 sends many calls over one connection, so there is no connection cost per call. The generated client is typed, which catches contract mistakes early. The trade-off is that browsers need a proxy, and binary traffic is harder to debug.

_Q: When would you use SSE instead of WebSockets?_
A: I use SSE when only the server sends updates, like notifications or a live order status. It is plain HTTP, so proxies and load balancers handle it well. The browser also reconnects by itself and resumes from the last event id. I use WebSockets only when the client also sends many messages, like in a chat or a game.

_Q: When should a call be sync, and when async?_
A: If the user is waiting for the answer, the call is sync, for example checking stock before checkout. Side effects that can happen a bit later are async, like the confirmation email and the search index update. This keeps the user's request fast and short. It also means one slow downstream service does not break checkout.

_Q: How do you make a queue consumer idempotent?_
A: Each message carries a unique id from the producer. Before the consumer acts, it checks if it has already handled that id. I usually store handled ids in a table with a unique constraint, in the same transaction as the business change. If the insert fails because the id exists, the consumer skips the message.

_Q: What does exactly-once delivery really mean?_
A: The network can always lose an acknowledgement, so a message can always arrive twice. So "exactly-once" in practice means at-least-once delivery plus an idempotent consumer. Kafka has exactly-once inside Kafka, using transactions. But as soon as the consumer calls an outside system, like a payment API, you need idempotency again.

_Q: How do you scale WebSockets to millions of users?_
A: Each server holds many connections, and the load balancer spreads new connections across servers. A shared store, like Redis, records which server holds each user. To send a message, a server publishes it, and the server that holds the user delivers it. On deploys, clients reconnect with a random delay, so the servers are not flooded at once.

## Words to know

| Term                 | Meaning                                                         |
| -------------------- | --------------------------------------------------------------- |
| Synchronous (sync)   | The caller waits for the answer.                                |
| Asynchronous (async) | The caller sends a message and does not wait.                   |
| Resource             | A thing in a REST API, with its own URL.                        |
| Resolver             | A GraphQL function that loads the data for one field.           |
| N+1 queries          | One query for a list, then one more query for each item.        |
| DataLoader           | A tool that batches many small loads into one query.            |
| Protocol Buffers     | A typed, compact binary format used by gRPC.                    |
| SSE                  | Server-Sent Events: a long HTTP response that streams events.   |
| WebSocket            | A two-way connection that stays open.                           |
| Producer / consumer  | The service that sends / receives messages.                     |
| Idempotent           | Doing it twice gives the same result as doing it once.          |
| Decoupled            | Services that do not need each other to be up at the same time. |
| Latency              | How long one request takes.                                     |
| Throughput           | How many requests or messages are handled per second.           |
