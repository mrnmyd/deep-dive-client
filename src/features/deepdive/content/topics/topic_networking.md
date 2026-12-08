# Networking: DNS, load balancers, round robin, consistent hashing, Nginx

## In one line

Networking in system design is the path a request takes from the user to your server. It covers DNS, CDNs, load balancers, reverse proxies and the protocols between them.

## Why interviewers ask this

- Every system design answer starts with "the request reaches our service". You must explain how, and what can fail on the way.
- Consistent hashing and load balancing come up in almost every design round.
- Interviewers want to see that you pick a component for a reason, not because it is popular.

## How a request reaches your server

```mermaid
flowchart LR
  User["User browser"] --> DNS["DNS resolver"]
  DNS --> CDN["CDN edge"]
  CDN --> LB["Load balancer"]
  LB --> App["App servers"]
  App --> Cache[("Redis")]
  App --> DB[("Database")]
```

1. The browser asks **DNS** for the IP address of `api.example.com`.
2. The request goes to the nearest **CDN** edge. The CDN answers from its cache if it can.
3. Other requests go to the **load balancer**. It picks a healthy app server.
4. The app server reads from the cache or the database and sends the response back.

Each box adds some latency and can fail. A good design knows what each box gives you and what it costs.

## DNS

**DNS (Domain Name System)** turns a name like `api.example.com` into an IP address. Answers are cached by the browser, the OS and the resolver.

| Record | What it stores                                     |
| ------ | -------------------------------------------------- |
| A      | An IPv4 address                                    |
| AAAA   | An IPv6 address                                    |
| CNAME  | Another name (an alias)                            |
| MX     | The mail server for the domain                     |
| TXT    | Free text, for example SPF or domain checks        |
| SRV    | The host and port of a service                     |
| NS     | The name servers that are responsible for the zone |

### TTL

- **TTL (time to live)** says how long a resolver may cache an answer.
- A low TTL lets you move traffic quickly, but it causes more DNS lookups.
- A high TTL means fewer lookups, but changes take longer to reach users.

### Why DNS is a bad failover tool

DNS changes are not instant. Some resolvers and clients keep old answers longer than the TTL. So do not plan to fix an outage by changing DNS records.

Better options:

- **Anycast:** many edge locations share one IP address. Internet routing sends each user to the nearest healthy one.
- **Health-checked load balancers:** the load balancer stops sending traffic to a failed server in seconds.
- **GSLB (global server load balancing):** DNS answers that use health checks and the user's location. It still depends on TTLs, so keep them short.

## Load balancers

A **load balancer** spreads incoming requests across many servers. It also runs **health checks** and stops sending traffic to servers that fail them.

```mermaid
flowchart LR
  Req["Requests"] --> LB["Load balancer"]
  LB --> S1["Server 1"]
  LB --> S2["Server 2"]
  LB --> S3["Server 3"]
  HC["Health checks"] -.-> S1
  HC -.-> S2
  HC -.-> S3
```

### Layer 4 and Layer 7

| Question         | Layer 4 (TCP/UDP)           | Layer 7 (HTTP, gRPC)                 |
| ---------------- | --------------------------- | ------------------------------------ |
| What it sees     | IP addresses and ports      | Method, host, path, headers          |
| Route by URL?    | No                          | Yes                                  |
| End TLS?         | Usually no (passes it on)   | Yes                                  |
| Retry a request? | No                          | Yes, for safe (idempotent) requests  |
| Overhead         | Low                         | Higher, because it reads HTTP        |
| Typical use      | Databases, brokers, raw TCP | Web apps, APIs, microservice routing |

### How it picks a server

| Strategy             | How it works                              | Good fit for                              |
| -------------------- | ----------------------------------------- | ----------------------------------------- |
| Round robin          | Each server in turn                       | Stateless servers of the same size        |
| Least connections    | The server with the fewest open requests  | Long requests, or requests of mixed cost  |
| Weighted             | Bigger servers get a bigger share         | Servers of different sizes                |
| Hash on a key        | The same key always goes to one server    | Sticky sessions, local caches, shards     |
| Power of two choices | Pick two at random, use the less busy one | Large fleets, with almost no coordination |

### The load balancer must not fail alone

A single load balancer is a **single point of failure**. Run at least two, or use a managed cloud load balancer that is already redundant.

## Consistent hashing

### The problem with hash mod N

- A simple way to pick a cache server is `hash(key) % N`, where N is the number of servers.
- When N changes, almost every key maps to a different server.
- Going from 10 to 11 servers moves about 90% of keys. The cache becomes almost empty, and the database gets a sudden spike of load.

### How the ring works

- Put servers and keys on the same **hash ring**, a circle of hash values.
- Each key belongs to the first server you meet when you move clockwise from the key.
- When you add or remove a server, only the keys next to it move. That is about `1/N` of the keys.

```mermaid
flowchart LR
  K1["key1 (hash 0x35)"] -.-> B["Server B (0x40)"]
  K2["key2 (hash 0x80)"] -.-> C["Server C (0x90)"]
  K3["key3 (hash 0xA0)"] -.-> D["Server D (0xC0)"]
```

If server C is removed, only the keys between B and C move. They go to D, and every other key stays where it is.

### Virtual nodes

- With few servers, random ring positions give very uneven shares.
- So each real server gets many positions on the ring, called **virtual nodes**.
- This spreads the keys evenly. It also lets a bigger server take more virtual nodes.

```java
// A consistent hash ring with virtual nodes
class HashRing<T> {
    private final NavigableMap<Integer, T> ring = new TreeMap<>();
    private final int virtualNodes;

    HashRing(int virtualNodes) { this.virtualNodes = virtualNodes; }

    void add(T node) {
        for (int i = 0; i < virtualNodes; i++) ring.put(hash(node + "#" + i), node);
    }

    T nodeFor(String key) {
        if (ring.isEmpty()) return null;
        var entry = ring.ceilingEntry(hash(key));   // first node clockwise
        return entry != null ? entry.getValue() : ring.firstEntry().getValue();
    }

    private int hash(String s) { return Hashing.murmur3_32_fixed().hashUnencodedChars(s).asInt(); }
}
```

`Hashing` is from Guava. Use a hash that spreads values well, like MurmurHash. Do not use `String.hashCode()`, because its values are not spread evenly.

Consistent hashing is used by Cassandra, DynamoDB, Memcached clients and many CDNs.

## CDN

A **CDN (Content Delivery Network)** keeps copies of content in many edge locations close to users. The first request goes to your server, called the **origin**. Later requests are served from the edge until the copy expires.

| Benefit          | Why it helps                                         |
| ---------------- | ---------------------------------------------------- |
| Lower latency    | The edge is close to the user                        |
| Less origin load | Most requests never reach your servers               |
| DDoS protection  | The edge absorbs large attacks                       |
| TLS at the edge  | The TLS handshake is short, because the edge is near |

The hard part is **invalidation**: removing an old copy when the content changes. You either wait for the TTL, or you send a purge request.

### Cache headers

- `Cache-Control: public, max-age=31536000, immutable` is for files with a hash in the name, like `app.3f9a.js`.
- `Cache-Control: private, no-store` is for personal data. Shared caches must not keep it.
- `s-maxage` sets the TTL for shared caches like CDNs only.
- `Vary: Accept-Encoding` tells the cache to keep a separate copy for each encoding.

## Reverse proxy

A **reverse proxy** sits in front of your servers. It accepts the client connection and forwards the request. Nginx, HAProxy and Envoy are common examples.

It does work that your app should not do:

- End TLS and compress responses.
- Limit request rates.
- Route by path or header.
- Serve static files and cache responses.
- Keep a pool of connections to the backends.

```nginx
# Nginx: weighted backends, one backup, and static files
upstream api {
    server backend-1.internal:8080 weight=2;
    server backend-2.internal:8080;
    server backend-3.internal:8080 backup;
}
server {
    listen 443 ssl;
    http2 on;
    server_name api.example.com;
    location / {
        proxy_pass http://api;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 30s;
    }
    location /static/ { root /var/www; expires 1y; }
}
```

Since Nginx 1.25.1, you turn on HTTP/2 with `http2 on;`. The old `listen 443 ssl http2` form is deprecated.

**Envoy** is the proxy inside most service meshes, like Istio. It runs next to each service as a **sidecar**.

## TCP and HTTP versions

A new TCP connection costs one round trip, and TLS 1.3 adds one more. For most apps, **latency** limits speed more than bandwidth does. So reusing connections matters.

| Version  | Main idea                                                        |
| -------- | ---------------------------------------------------------------- |
| HTTP/1.1 | One request at a time per connection. Keep-alive reuses it.      |
| HTTP/2   | Many requests at the same time over one TCP connection           |
| HTTP/3   | Runs on QUIC over UDP. A lost packet blocks only its own stream. |

- **Head-of-line blocking** means one slow or lost item blocks everything behind it.
- HTTP/2 fixes this for HTTP requests. But one lost TCP packet still blocks all streams on the connection.
- HTTP/3 fixes it at the transport level too. QUIC also keeps a connection alive when a phone moves from Wi-Fi to mobile data.
- HTTP/2 server push was removed from Chrome in 2022. Do not plan a design around it.

## Common mistakes

- **Fixing an outage by changing DNS.** Old answers stay cached. Use anycast or health-checked load balancers.
- **Sticky sessions everywhere.** If one server dies, its users lose their sessions. Keep servers stateless and store sessions in a shared store like Redis.
- **Using hash mod N for cache servers.** Adding one node moves almost every key. Use consistent hashing.
- **Plain HTTP inside the network.** "Internal" traffic can still be read. Re-encrypt after the edge, or use mTLS in a service mesh.
- **One load balancer.** It becomes the single point of failure.

## How to answer in the interview

_Q: How does a load balancer choose where to send a request?_
A: It uses a strategy like round robin, least connections, weighted or hash on a key. A Layer 4 balancer decides from IP addresses and ports. A Layer 7 balancer can also use the URL path or headers. In all cases, health checks remove failed servers from the list.

_Q: Why is consistent hashing better than `hash mod N` for a distributed cache?_
A: With `hash mod N`, adding or removing a server moves almost every key. The cache becomes empty and the database gets a spike of load. With consistent hashing, only about `1/N` of the keys move. Virtual nodes spread the keys evenly, so no server gets too large a share.

_Q: When would you choose a Layer 4 load balancer over Layer 7?_
A: I use Layer 4 for traffic that is not HTTP, like database or message broker connections. It has lower overhead and does not need to understand the protocol. The trade-off is that it cannot route by URL or retry a request. For HTTP APIs, I almost always choose Layer 7.

_Q: Why should you not use DNS for failover during an outage?_
A: DNS answers are cached in many places, and some caches ignore short TTLs. So users can keep going to the failed IP for a long time. I prefer anycast, where routing moves users in seconds. Inside one region, a load balancer with health checks does the same job.

_Q: What does a CDN give you, and what is the hard part?_
A: A CDN serves content from edge locations near the user. This cuts latency and takes most of the load off the origin servers. It also absorbs large DDoS attacks. The hard part is invalidation, so I use file names with a content hash and long TTLs for static files.

_Q: What is the difference between HTTP/2 and HTTP/3?_
A: Both send many requests at the same time over one connection. HTTP/2 runs on TCP, so one lost packet blocks every stream on that connection. HTTP/3 runs on QUIC over UDP, so a lost packet only blocks its own stream. QUIC also survives a network change, which helps mobile users a lot.

_Q: Where would you end TLS in your design?_
A: I end TLS at the edge, on the CDN or the load balancer. This keeps certificates in one place and removes that CPU work from the app servers. But I do not send plain HTTP inside the network. I re-encrypt to the backend, or use mTLS through a service mesh.

## Words to know

| Term                    | Meaning                                                              |
| ----------------------- | -------------------------------------------------------------------- |
| DNS                     | The system that turns a domain name into an IP address.              |
| TTL                     | How long a cached answer stays valid.                                |
| Anycast                 | Many locations share one IP; routing sends users to the nearest one. |
| Load balancer           | Spreads requests across servers and skips unhealthy ones.            |
| Health check            | A regular request that tests if a server is working.                 |
| Layer 4 / Layer 7       | Balancing by IP and port, or by HTTP details like path and headers.  |
| Consistent hashing      | A hash ring where adding a server moves only a small share of keys.  |
| Virtual node            | One of many ring positions for the same real server.                 |
| CDN                     | A network of edge servers that cache content near users.             |
| Origin                  | Your own server, where the CDN gets content from.                    |
| Reverse proxy           | A server in front of your servers that forwards requests to them.    |
| Head-of-line blocking   | One slow or lost item blocks everything behind it.                   |
| Single point of failure | One part whose failure stops the whole system.                       |
| Latency                 | How long one request takes.                                          |
| Overhead                | The extra cost (CPU, memory, time) that something adds.              |
