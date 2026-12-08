# Walkthrough: chat / messaging system (WhatsApp-lite)

## In one line

A chat system delivers messages between users in real time and keeps them in order. It also stores them, so offline users get them later. The hard parts are millions of open connections, ordering, and delivery that never loses a message.

## Why interviewers ask this

- It is the standard real-time design. It tests long-lived connections, routing between servers and delivery guarantees.
- Many details have a clear right answer, like "save first, then deliver". Interviewers check that you know them.
- It leads into good follow-ups: groups, presence, many devices, receipts and encryption.

## Requirements

**Functional:**

- One-to-one chat and group chat (up to about 1,000 members).
- Delivery status: sent, delivered, read.
- Online status ("last seen").
- Message history on every device.
- Push notifications for offline users.

**Non-functional:**

- Message delivery under 200 ms when both users are online.
- Order is correct inside each chat.
- No message is ever lost after the sender sees "sent".
- High availability: chat must work during partial failures.

## Estimates

```text
DAU                         = 50 million
Messages per user per day   = 40
Messages per day            = 2 billion  ≈ 23,000/s (peak ≈ 70,000/s)
Message size                ≈ 200 bytes
Storage per day             ≈ 400 GB, ≈ 145 TB per year (×3 replicas ≈ 440 TB)
Online at peak              ≈ 15 million open connections
```

- Message rate is moderate. The harder number is **15 million open connections**.
- If one server holds about 100,000 connections, we need about 150 connection servers, plus spare.

## High-level design

```mermaid
flowchart LR
  A["Client A"] <-->|WebSocket| G1["Chat gateway 1"]
  B["Client B"] <-->|WebSocket| G2["Chat gateway 2"]
  G1 --> M["Message service"]
  G2 --> M
  M --> DB[("Cassandra: messages")]
  M --> Reg[("Redis: user to gateway")]
  M -->|deliver| G2
  M --> Push["Push service (APNs, FCM)"]
```

| Part                | Job                                                             |
| ------------------- | --------------------------------------------------------------- |
| Chat gateway        | Holds WebSocket connections. No business logic.                 |
| Connection registry | Redis map: user and device → which gateway holds the connection |
| Message service     | Checks, numbers, saves and routes each message                  |
| Message store       | Cassandra, partitioned by chat                                  |
| Push service        | Sends a notification through APNs or FCM to offline devices     |

## Connections

- The client opens a **WebSocket** over TLS and sends its auth token.
- The gateway checks the token and writes `user:device → gateway-7` into the registry, with a TTL.
- Client and server send a **heartbeat** every 30 seconds or so. Missed heartbeats mean the connection is dead, and the registry entry is removed.
- Any gateway can hold any user. The registry, not the load balancer, says where each user is.

```mermaid
sequenceDiagram
  participant C as Client
  participant LB as Load balancer
  participant G as Gateway
  participant R as Registry
  C->>LB: Open WebSocket with token
  LB->>G: Pick any healthy gateway
  G->>G: Check token
  G->>R: user 42, phone is on gateway 7
  G-->>C: Connected
  Note over C,G: Heartbeat every 30 seconds
```

When a gateway is deployed, its connections drop. Clients reconnect with a random delay, so they do not all hit the other gateways at once.

## Sending a message

```mermaid
sequenceDiagram
  participant A as Sender
  participant G1 as Gateway 1
  participant M as Message service
  participant DB as Message store
  participant G2 as Gateway 2
  participant B as Receiver
  A->>G1: send (client msg id, chat 7, "hi")
  G1->>M: forward
  M->>DB: save with next sequence number
  M-->>A: sent (one tick)
  M->>G2: deliver (registry says B is on gateway 2)
  G2->>B: push over WebSocket
  B-->>M: delivered (two ticks)
```

### Save first, then deliver

- The service saves the message **before** it says "sent" or delivers it.
- If it crashes after saving, the receiver still gets the message on the next sync.
- If it delivered first and then crashed, the message could be shown once and then be lost forever.

### No duplicates on retry

- The client creates a unique **client message id** for each message.
- If the network drops, the client sends the same message again with the same id.
- The service stores the id with a unique constraint, so the retry does not create a second message.

## Ordering

Order matters **inside one chat**, not across chats.

- Each chat has a **sequence number** that grows by one for each message.
- One owner assigns it: the message service instance that owns that chat, or a conditional update on a per-chat counter.
- Clients sort by sequence number, not by their own clock, because phone clocks are often wrong.
- A gap in the numbers tells the client that it missed a message. It then fetches the missing range.

If you use Kafka between services, use `chat_id` as the message key. Then all messages of one chat stay in one partition, in order.

## Storage

```sql
-- Cassandra: one partition per chat and month, newest first
CREATE TABLE messages (
  chat_id     uuid,
  month       text,
  seq         bigint,
  sender_id   uuid,
  client_id   uuid,
  body        blob,
  created_at  timestamp,
  PRIMARY KEY ((chat_id, month), seq)
) WITH CLUSTERING ORDER BY (seq DESC);
```

- The **partition key** `(chat_id, month)` keeps one chat's messages together, and the month stops a partition from growing forever.
- The **clustering key** `seq` sorts messages inside the partition, so "the last 50 messages" is one fast read.
- Cassandra fits because the workload is mostly writes, and every read is "messages of one chat, by range".

## Offline users

1. The registry has no live connection for the receiver.
2. The message is already saved, so nothing is lost.
3. The push service sends a notification through **APNs** (Apple) or **FCM** (Google).
4. When the app opens, it asks: "give me chat 7 after sequence 1,042". The service reads the range and sends it.

The message store is the **source of truth**. The WebSocket push is only the fast path.

## Groups

- A group message is saved **once**, in the group's partition. It is not copied into each member's inbox.
- For delivery, the service gets the member list and finds each online member in the registry.
- It sends one batch to each gateway, with all of that gateway's members in it. A gateway then pushes to its local connections.
- Offline members get a push notification and fetch the message later.

For very large channels, like 100,000 followers, do not push to everyone. Members fetch new messages when they open the channel. This is **fan-out on read**.

## Receipts and presence

### Receipts

- One tick: the server saved the message.
- Two ticks: the receiver's device got it.
- Read: the receiver opened the chat.

Store receipts as "read up to sequence N" for each user and chat, not one row per message. One update then covers many messages.

### Presence

- Each gateway refreshes `presence:user:42` in Redis with a TTL of about 60 seconds.
- If the gateway dies, the key expires, and the user shows as offline within a minute.
- Only send presence changes to users who have that chat open. Sending every change to every contact creates huge traffic.

## Many devices

- The registry stores one entry for each device, not each user.
- A message goes to every online device of the receiver, and to the sender's other devices.
- Each device keeps its own "synced up to" sequence, so it can fetch what it missed.

## End-to-end encryption

With **end-to-end encryption (E2EE)**, only the devices can read messages. The server stores and forwards encrypted data.

- WhatsApp and Signal use the Signal protocol for one-to-one chats.
- Groups need extra key management. **MLS** (Messaging Layer Security, RFC 9420) is the newer standard for large groups.
- The trade-off: the server cannot search messages, and push notifications cannot show the text unless the device decrypts it.

## Common mistakes

- **Delivering before saving.** A crash in between loses the message.
- **No client message id.** Network retries create duplicate messages.
- **Sorting by device time.** Phone clocks are wrong; use a server sequence number.
- **One Kafka topic per chat.** Millions of topics overload Kafka. Use a key, not a topic, per chat.
- **Copying group messages into every member's inbox.** Storage and write load grow with group size.
- **Sending every presence change to every contact.** It creates more traffic than the messages.

## How to answer in the interview

_Q: How does a message reach a user connected to another server?_
A: When a user connects, the gateway writes "this user and device is on gateway 7" into a Redis registry. The message service saves the message, looks up the receiver in the registry, and sends it to that gateway. The gateway pushes it over the user's WebSocket. If the registry has no entry, the user is offline, so we send a push notification instead.

_Q: How do you make sure no message is lost?_
A: The service saves the message to a replicated store before it tells the sender "sent". Delivery over the WebSocket is only the fast path. If it fails, the device gets the message on its next sync, by asking for everything after its last sequence number. So the store is the source of truth, and a crash cannot lose an acknowledged message.

_Q: How do you keep messages in order?_
A: I order inside each chat with a sequence number that the server assigns. One owner assigns numbers for a chat, so there are no ties or clock problems. Clients sort by that number, and a gap tells them to fetch the missing messages. I never trust phone clocks for order.

_Q: How do you avoid duplicate messages when the client retries?_
A: The client gives each message a unique id before it sends it. A retry after a timeout uses the same id. The server stores that id with a unique constraint, so the second copy is detected and only acknowledged again. This makes sending idempotent.

_Q: How does group chat work at scale?_
A: The message is saved once, in the group's partition, not copied per member. Then the service finds the online members in the registry and sends one batch to each gateway. Offline members get a push and fetch later. For huge channels, members pull new messages when they open the channel, instead of the server pushing to everyone.

_Q: How do you handle millions of open connections?_
A: Gateways only hold connections, so each one can keep about 100,000 of them. I scale them out behind a load balancer, and keep routing data in the registry, not on the gateway. Heartbeats find dead connections. On deploys, clients reconnect with a random delay, so the other gateways are not flooded.

_Q: Why Cassandra for messages?_
A: The workload is mostly writes, and almost every read is "the latest messages of one chat". With the chat id in the partition key and the sequence as the clustering key, that read is one fast range scan. Cassandra also scales writes by adding nodes and replicates across zones. I add the month to the partition key, so very active chats do not create huge partitions.

## Words to know

| Term                | Meaning                                                         |
| ------------------- | --------------------------------------------------------------- |
| WebSocket           | A two-way connection between client and server that stays open. |
| Gateway             | A server that only holds client connections.                    |
| Connection registry | A map from each user's device to the gateway that holds it.     |
| Heartbeat           | A small regular message that proves a connection is alive.      |
| Sequence number     | A number per chat that grows by one for each message.           |
| Client message id   | A unique id the client gives a message, to detect retries.      |
| Idempotent          | Doing it twice gives the same result as doing it once.          |
| Partition key       | The part of the key that decides where a row is stored.         |
| Clustering key      | The part of the key that sorts rows inside a partition.         |
| Fan-out             | Sending one message to many receivers.                          |
| Push notification   | A message sent through Apple or Google to wake the app.         |
| Presence            | Whether a user is online right now.                             |
| E2EE                | End-to-end encryption: only the devices can read the messages.  |
| Source of truth     | The one place that holds the correct data.                      |
