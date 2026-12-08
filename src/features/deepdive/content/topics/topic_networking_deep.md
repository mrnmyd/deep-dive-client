# Networking deep dive: TLS handshake, HTTP/3 + QUIC, TCP slow-start, BGP routing

## In one line

Most web latency comes from round trips, not bandwidth. TCP, TLS and QUIC decide how many round trips a request needs. BGP decides which path packets take across the internet.

## Why interviewers ask this

- "Why is the first request slow?" and "what does HTTP/3 change?" are common senior questions.
- The answers explain real choices: connection pools, keep-alive, CDNs and TLS settings.
- Outage stories, like BGP leaks and certificate expiry, show if you understand how the internet works beneath your service.

## Round trips are the real cost

A **round trip time (RTT)** is the time for a packet to go to the server and back. Within one region it is about 1 ms. Across an ocean it is about 100–250 ms.

| Step for a new HTTPS connection | Round trips (TLS 1.3 over TCP) |
| ------------------------------- | ------------------------------ |
| DNS lookup (if not cached)      | About 1, to the resolver       |
| TCP handshake                   | 1                              |
| TLS 1.3 handshake               | 1                              |
| HTTP request and response       | 1                              |

So a cold request across an ocean can take about 4 RTTs before any data arrives. That can be close to a second. A reused connection needs only the last step.

## TCP

**TCP** gives a reliable, ordered stream of bytes. It retransmits lost packets and slows down when the network is congested.

### Three-way handshake

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: SYN
    S->>C: SYN-ACK
    C->>S: ACK (data can follow)
    Note over C,S: One round trip before the request is sent
```

### Slow start and congestion control

TCP does not know how fast the path is, so it starts slowly.

- The **congestion window** limits how much unacknowledged data can be in flight. Linux starts at 10 packets, about 14 KB.
- In **slow start**, the window doubles every round trip until a packet is lost or a limit is reached.
- After a loss, it reduces the window and grows it more carefully.

```mermaid
flowchart LR
  A["RTT 1: about 14 KB"] --> B["RTT 2: about 28 KB"] --> C["RTT 3: about 56 KB"] --> D["... doubles until loss"]
  D --> E["Loss: cut the window, then grow slowly"]
```

On a long, fast path, slow start takes many round trips to reach full speed. Most small responses finish before TCP ever gets there. This is why reusing warm connections matters so much.

**Congestion control algorithms:** Linux uses **CUBIC** by default. Google's **BBR** estimates bandwidth and delay instead of waiting for loss. It often does better on long or lossy links, and many large services enable it.

### Head-of-line blocking

TCP delivers bytes in order. If one packet is lost, every byte after it waits in the kernel until the retransmission arrives. This is **head-of-line (HOL) blocking**.

## TLS 1.3

**TLS** encrypts the connection and proves the server's identity. TLS 1.3 (2018) needs one round trip for a full handshake. TLS 1.2 needed two.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: ClientHello with supported ciphers and a key share
    S->>C: ServerHello, key share, certificate, Finished
    Note over C: Check the certificate chain and derive session keys
    C->>S: Finished, then the encrypted HTTP request
```

What the handshake achieves:

- **Key agreement:** both sides compute a shared secret with **ECDHE**, usually X25519. Someone who sees all the traffic still cannot compute it.
- **Server identity:** the server proves it owns the private key for a certificate signed by a trusted **certificate authority (CA)**.
- **Forward secrecy:** each session uses fresh keys. Stealing the server's private key later does not decrypt old recordings. TLS 1.3 requires it.

TLS 1.3 also removed old, weak options. Only **AEAD** ciphers remain, which encrypt and check integrity together: AES-GCM and ChaCha20-Poly1305.

**Post-quantum key exchange** is rolling out now. Major browsers and CDNs support a hybrid of X25519 and ML-KEM. It protects today's traffic against future quantum computers.

### 0-RTT resumption

When a client reconnects, TLS 1.3 lets it send **early data** in its first message. It uses a key from the last session. That saves a round trip.

The catch: an attacker can capture early data and **replay** it. Servers should accept 0-RTT only for safe, idempotent requests, like a plain `GET`.

### Certificates in practice

- **Certificate Transparency (CT):** CAs publish every certificate in public logs, and browsers require this. Domain owners can watch the logs for certificates they did not request.
- **Short lifetimes:** since March 2026, public certificates last at most 200 days. The limit falls to 47 days by 2029, so automate renewal with ACME, for example Let's Encrypt or cert-manager.
- **Expired certificates** are a common cause of outages. Monitor expiry dates.

## HTTP/2

HTTP/1.1 sends one request at a time per connection, so browsers open about six connections per site. **HTTP/2** sends many requests at once over one connection, as separate **streams**.

| Feature                 | HTTP/1.1      | HTTP/2                                |
| ----------------------- | ------------- | ------------------------------------- |
| Requests per connection | One at a time | Many at once (multiplexed)            |
| Format                  | Text          | Binary frames                         |
| Header compression      | None          | HPACK                                 |
| Server push             | No            | Defined, but browsers removed support |

The flaw: all streams share one TCP connection. One lost packet stalls **every** stream, because of TCP head-of-line blocking.

## HTTP/3 and QUIC

**HTTP/3** runs on **QUIC**, a transport built on UDP. QUIC handles reliability, streams, congestion control and encryption itself, in user space.

```mermaid
flowchart TB
  subgraph Old["HTTP/2 stack"]
    H2["HTTP/2"] --> TLS["TLS"] --> TCP["TCP"] --> IP1["IP"]
  end
  subgraph New["HTTP/3 stack"]
    H3["HTTP/3"] --> Q["QUIC (TLS 1.3 built in)"] --> UDP["UDP"] --> IP2["IP"]
  end
```

| Problem                    | TCP + TLS                  | QUIC                                 |
| -------------------------- | -------------------------- | ------------------------------------ |
| Setup cost                 | 2 RTTs (TCP, then TLS)     | 1 RTT; 0 RTT when resuming           |
| One lost packet            | Stalls all streams         | Stalls only its own stream           |
| Phone switches Wi-Fi to 4G | Connection breaks (new IP) | Continues, using a **connection ID** |
| Changing the protocol      | Needs OS kernel updates    | Ships in apps and libraries          |
| Encryption                 | Added by TLS               | Always on, headers included          |

**Where it helps most:** mobile users, lossy networks and long distances. Inside a data centre, links are fast and rarely lose packets, so HTTP/2 or gRPC over TCP is usually fine.

**Costs:** QUIC uses more CPU than kernel TCP. Some corporate firewalls block UDP, so clients fall back to HTTP/2. Servers advertise HTTP/3 support with the `Alt-Svc` header or a DNS **HTTPS record**.

## DNS, in more depth

```mermaid
flowchart LR
  C["Client"] --> R["Recursive resolver"]
  R --> Root["Root servers"]
  R --> TLD["TLD servers (.com)"]
  R --> A["Authoritative servers"]
  A --> R
  R --> C
```

- The **recursive resolver** does the work and caches answers for their **TTL** (time to live).
- **DNSSEC** signs records so resolvers can detect forged answers. Adoption is still partial.
- **DNS over HTTPS (DoH)** and **DNS over TLS (DoT)** encrypt queries between the client and the resolver.
- Low TTLs help failover but add lookups. Many clients and resolvers also keep records longer than the TTL, so DNS alone is slow failover.

## BGP: how the internet routes

The internet is made of more than 70,000 **autonomous systems (ASes)**: networks run by ISPs, clouds and large companies. **BGP** (Border Gateway Protocol) is how they tell each other which IP ranges they can reach.

```mermaid
flowchart LR
  ISP["AS 64500: your ISP"] --> T1["AS 64501: backbone"]
  T1 --> Cloud["AS 64502: cloud region"]
  ISP -.->|peering| Other["AS 64503: another ISP"]
```

- Each AS **announces** the IP prefixes it owns, and passes on routes it has learned.
- Routers pick paths by policy first, like business deals and preferences, and then usually the shortest AS path.

### When BGP goes wrong

- **Route leaks and hijacks:** an AS announces prefixes it does not own, by mistake or on purpose. Traffic then flows to the wrong network. In 2008, Pakistan Telecom's announcement took YouTube offline worldwide.
- **RPKI** lets owners sign which AS may announce their prefixes. Networks that check it drop bad announcements. Adoption is growing but not complete.
- **Withdrawals:** in 2021, a configuration change made Facebook withdraw its own routes. Its DNS servers became unreachable, and its services went down for hours.

## Anycast

With **anycast**, many sites announce the same IP prefix. BGP sends each user to the nearest site, in network terms.

- **Lower latency:** users reach a nearby site.
- **DDoS absorption:** attack traffic spreads across all sites.
- **Failover:** if a site withdraws its route, traffic moves to the next nearest one.

Public DNS resolvers like `1.1.1.1` and `8.8.8.8`, the root DNS servers and CDNs all use anycast. Anycast suits short requests best. A route change during a long connection can send packets to a different site.

## What this means for your services

| Practice                                    | Why                                         |
| ------------------------------------------- | ------------------------------------------- |
| Reuse connections (keep-alive, pools)       | Skips TCP and TLS handshakes and slow start |
| Put a CDN or edge in front of global users  | Handshakes finish close to the user         |
| Enable HTTP/3 at the edge                   | Helps mobile and lossy networks             |
| Prefer TLS 1.3; disable TLS 1.0 and 1.1     | Faster handshake, no weak ciphers           |
| Automate certificate renewal and monitor it | Expired certificates cause outages          |
| Set client timeouts for connect and read    | A slow network should not hang your threads |

```java
// One shared JDK HttpClient: it pools and reuses connections
HttpClient client = HttpClient.newBuilder()
    .version(HttpClient.Version.HTTP_2)
    .connectTimeout(Duration.ofSeconds(3))
    .build();
// Set a per-request timeout too, with HttpRequest.newBuilder().timeout(...)
```

Create one client and reuse it. A new client per request loses the connection pool.

## Common mistakes

- **A new HTTP client or connection per request.** Every call pays for TCP, TLS and slow start.
- **Relying on DNS for fast failover.** Caches ignore or stretch TTLs. Use load balancer health checks or anycast.
- **Accepting 0-RTT for non-idempotent requests.** Replayed early data could repeat a payment.
- **Manual certificate renewal.** Someone eventually forgets. Automate it and alert on expiry.
- **Assuming HTTP/3 always works.** Some networks block UDP. Keep HTTP/2 as the fallback.
- **No timeouts on outgoing calls.** Default timeouts can be very long or infinite.

## How to answer in the interview

_Q: Why is the first request to a server slower than the rest?_
A: A cold request may need a DNS lookup, a TCP handshake and a TLS handshake before the HTTP request, which is several round trips. Then TCP slow start limits how much data can flow in the first round trips. Later requests on the same connection skip the handshakes and use a larger congestion window. That is why connection reuse and CDNs make such a difference.

_Q: What changed in TLS 1.3?_
A: The full handshake takes one round trip instead of two, because the client sends its key share in the first message. Old ciphers and RSA key exchange were removed, so forward secrecy is always on. It also added 0-RTT resumption, which saves another round trip. The catch is that 0-RTT data can be replayed, so I allow it only for idempotent requests.

_Q: What problem does HTTP/3 solve that HTTP/2 does not?_
A: HTTP/2 runs many streams over one TCP connection, so one lost packet stalls all of them. HTTP/3 runs on QUIC over UDP, where each stream recovers on its own. QUIC also combines the transport and TLS handshakes into one round trip, and it keeps a connection alive when the client's IP changes. The gains are largest for mobile users and lossy networks.

_Q: What is TCP slow start, and why does it matter?_
A: TCP starts with a small congestion window, about 14 KB on Linux, and doubles it every round trip until it sees loss. On a long, fast path, it takes many round trips to reach full speed. Most small responses finish before that happens, so latency, not bandwidth, limits them. Reusing warm connections and serving from nearby edges are the main fixes.

_Q: What is BGP, and how can it cause outages?_
A: BGP is how networks on the internet announce which IP ranges they can reach. Routers trust these announcements, so a wrong announcement can pull traffic to the wrong place, as in the 2008 YouTube incident. A network can also withdraw its own routes by mistake, like Facebook did in 2021. RPKI signing reduces hijacks, but it is not yet checked everywhere.

_Q: How does anycast help a global service?_
A: Many sites announce the same IP, and BGP sends each user to the nearest one. Users get lower latency, and a DDoS attack spreads across all the sites. If a site fails, it withdraws its route and traffic moves elsewhere. CDNs and public DNS resolvers rely on anycast.

_Q: Would you use HTTP/3 between your own backend services?_
A: Usually not. Inside a data centre, round trips are short and packet loss is rare, so QUIC's benefits are small. QUIC also uses more CPU than kernel TCP, and our tools and proxies are more mature for HTTP/2. I would enable HTTP/3 at the edge for users and keep HTTP/2 or gRPC inside.

## Words to know

| Term                   | Meaning                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| RTT                    | Round trip time: from client to server and back.                   |
| Congestion window      | How much unacknowledged data TCP may have in flight.               |
| Slow start             | TCP's doubling of the congestion window each round trip.           |
| Head-of-line blocking  | Later data waiting behind one lost packet.                         |
| TLS                    | The protocol that encrypts connections and checks server identity. |
| Forward secrecy        | Old sessions stay safe even if a long-term key is stolen later.    |
| 0-RTT                  | Sending data in the first message when resuming a TLS session.     |
| QUIC                   | A UDP-based transport with built-in TLS and independent streams.   |
| Connection ID          | QUIC's identifier that lets a connection survive an IP change.     |
| Autonomous system (AS) | A network with its own routing policy on the internet.             |
| BGP                    | The protocol networks use to share routes with each other.         |
| RPKI                   | Signed records of which networks may announce which IP ranges.     |
| Anycast                | One IP announced from many places; users reach the nearest.        |
