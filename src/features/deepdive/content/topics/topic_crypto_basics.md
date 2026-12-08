# Cryptography basics: hashing, signing, TLS handshake, symmetric vs asymmetric, encryption at rest

## In one line

Cryptography gives you a few basic tools: hashing, message authentication, symmetric encryption and asymmetric encryption. Combined correctly, they protect passwords, tokens, data in transit (TLS) and data at rest.

## Why interviewers ask this

- Developers make real decisions here: how to store passwords, how to sign tokens, how to protect a webhook, how to encrypt a column.
- Mistakes like MD5 passwords or a reused key are common and serious.
- "Explain the TLS handshake" is a classic question for backend and full-stack roles.

## Encoding vs hashing vs encryption

| Term       | Can you reverse it? | Needs a key? | Purpose                           | Example              |
| ---------- | ------------------- | ------------ | --------------------------------- | -------------------- |
| Encoding   | Yes, by anyone      | No           | Change the format, not security   | Base64, URL encoding |
| Hashing    | No (one-way)        | No           | Fingerprint, integrity, passwords | SHA-256, BCrypt      |
| Encryption | Yes, with the key   | Yes          | Keep data secret                  | AES, RSA             |

**Base64 is not encryption.** Anyone can decode it. A JWT payload is only Base64URL-encoded.

## The four primitives

```mermaid
flowchart LR
  H["Hash: fingerprint of data"]
  M["MAC / HMAC: fingerprint + shared secret"]
  S["Symmetric: one key encrypts and decrypts"]
  A["Asymmetric: public key + private key"]
```

| Primitive  | Gives you                                | Typical use                             |
| ---------- | ---------------------------------------- | --------------------------------------- |
| Hash       | Integrity (data did not change)          | Checksums, file fingerprints            |
| HMAC       | Integrity + authenticity (shared secret) | Webhook signatures, HS256 JWTs          |
| Symmetric  | Confidentiality, fast                    | Encrypting data, TLS traffic            |
| Asymmetric | Key exchange and signatures              | TLS handshake, RS256 JWTs, certificates |

## Hashing

- A **hash function** turns any input into a fixed-size output, like 256 bits for SHA-256.
- The same input always gives the same hash. A tiny change gives a completely different hash.
- It is **one-way**: you cannot get the input back from the hash.
- Good hashes: **SHA-256**, SHA-3. Broken for security: **MD5** and **SHA-1** (collisions can be created).

### Password hashing

Normal hashes like SHA-256 are **too fast** for passwords. An attacker with a GPU can try billions of guesses per second.

- Use a **slow, salted** password hash: **Argon2id**, **BCrypt** or SCrypt.
- A **salt** is a random value stored with each hash. Two users with the same password get different hashes, and precomputed tables (**rainbow tables**) do not work.
- A **cost factor** (work factor) makes each guess slow. Increase it as hardware gets faster.
- In Spring: `BCryptPasswordEncoder` or the delegating password encoder. Never write your own.

```java
// BCrypt adds the salt and cost into the stored string, like "$2a$12$...".
PasswordEncoder encoder = new BCryptPasswordEncoder(12);
String stored = encoder.encode(rawPassword);
boolean ok = encoder.matches(loginPassword, stored);
```

## HMAC and digital signatures

### HMAC

- **HMAC** = a hash combined with a **shared secret key**.
- Only someone with the key can create a valid HMAC. So it proves the message is **unchanged** and came from someone who **knows the key**.
- Typical use: **webhooks**. A payment provider sends `X-Signature: HMAC-SHA256(body, secret)`. You compute it again and compare.
- Compare signatures with a **constant-time** comparison (`MessageDigest.isEqual`), so attackers cannot learn the value from timing.

### Digital signatures

- The sender signs with their **private key**. Anyone can check the signature with the **public key**.
- This proves **who** signed it (authenticity), that it was not changed (integrity), and the sender cannot deny it (**non-repudiation**).
- Uses: RS256 and ES256 JWTs, code signing, TLS certificates.
- HMAC vs signature: HMAC needs the same secret on both sides. A signature lets many services verify with only the public key.

## Symmetric encryption

- **One key** encrypts and decrypts. It is very fast, so it is used for large amounts of data.
- The standard algorithm is **AES** (128 or 256-bit keys).
- Use an **authenticated mode** like **AES-GCM**. It encrypts and also detects any change to the data.
- **Never use ECB mode.** It encrypts equal blocks to equal output, so patterns in the data stay visible.
- GCM needs a unique **nonce** (IV) for every encryption with the same key. **Reusing a nonce** breaks the security badly.
- The hard part is **key management**: where the key is stored, who can use it, and how to rotate it.

## Asymmetric encryption

- A **key pair**: a public key (share it with anyone) and a private key (keep it secret).
- Data encrypted with the public key can only be decrypted with the private key.
- Algorithms: **RSA** (2048+ bits), and **elliptic curve** (ECC) like ECDSA and X25519, which use much smaller keys for the same security.
- It is **much slower** than symmetric encryption, so it is not used for bulk data.

### Hybrid encryption

Real systems use both:

1. Use asymmetric cryptography to **agree on** or send a random symmetric key.
2. Use that symmetric key (AES) to encrypt the actual data.

TLS works exactly like this.

## TLS handshake

**TLS** protects data in transit (HTTPS). TLS 1.3 is the current version, and TLS 1.2 is still common.

```mermaid
sequenceDiagram
  participant C as Client (browser)
  participant S as Server
  C->>S: ClientHello: TLS versions, cipher suites, key share
  S->>C: ServerHello: chosen cipher, server key share
  S->>C: Certificate + CertificateVerify (signed) + Finished
  Note over C: Check the certificate chain and hostname, derive keys
  C->>S: Finished
  C->>S: Encrypted HTTP request (AES-GCM or ChaCha20)
```

1. The client sends supported versions and ciphers, plus its **key share** for the key exchange (ECDHE).
2. The server picks the cipher, sends its own key share, its **certificate**, and a signature that proves it has the private key.
3. Both sides compute the same **session keys** from the key shares. The keys never travel over the network.
4. The client checks the certificate: is it signed by a trusted **Certificate Authority (CA)**, not expired, and for the right hostname?
5. All further data is encrypted with fast symmetric encryption.

### Important points

- TLS 1.3 needs only **one round trip** (1-RTT) before sending data. TLS 1.2 needed two.
- **0-RTT resumption** (TLS 1.3): a returning client can send early data **together with the ClientHello**. It is faster, but this early data can be **replayed** by an attacker, so use it only for safe, idempotent requests like `GET`.
- **Forward secrecy**: TLS 1.3 always uses ephemeral (ECDHE) keys. If the server's private key is stolen later, old recorded traffic still cannot be decrypted.
- **Post-quantum**: browsers and CDNs now commonly use a hybrid key exchange with **ML-KEM** (X25519MLKEM768), to protect against future quantum computers. Java 24 added ML-KEM and ML-DSA to the JDK.

### Certificates and mTLS

- A **certificate** binds a public key to a domain name, and is signed by a CA. Browsers trust a list of root CAs.
- The server sends its certificate plus **intermediate** certificates up to a trusted root. This is the **certificate chain**.
- **Mutual TLS (mTLS)**: the client also presents a certificate. Common between microservices, often handled by a service mesh like Istio.
- Let's Encrypt gives free certificates and renews them automatically.

## Encryption at rest

**Encryption at rest** protects stored data if a disk, backup or database file is stolen.

| Level                | What it protects against                    | Example                                           |
| -------------------- | ------------------------------------------- | ------------------------------------------------- |
| Disk / volume        | Stolen disks or snapshots                   | AWS EBS encryption, full-disk encryption          |
| Database (TDE)       | Stolen database files and backups           | Transparent Data Encryption in the DB             |
| Column / field level | Database admins, SQL injection reading data | Encrypt PAN, Aadhaar, or health fields in the app |

- Disk and TDE encryption are **transparent**: the app and anyone with DB access still see plain data.
- **Field-level encryption** in the app protects even from people with DB access, but you cannot easily search or index the encrypted fields.

### Envelope encryption

```mermaid
flowchart LR
  KMS["KMS: master key (never leaves KMS)"] -->|encrypts| DEK["Data key"]
  DEK -->|encrypts| Data["Your data"]
  Store["Store: encrypted data + encrypted data key"]
```

- A **KMS** (Key Management Service, like AWS KMS or HashiCorp Vault) keeps the **master key**.
- For each record or file, you create a **data encryption key (DEK)**, encrypt the data with it, then ask the KMS to encrypt the DEK.
- You store the encrypted data with the encrypted DEK.
- **Key rotation** is easy: rotate the master key without re-encrypting all data. Access to the master key is logged and controlled.

## Random numbers

- Use `SecureRandom` for tokens, IDs, salts and keys. `Random` and `Math.random()` are **predictable**.
- `UUID.randomUUID()` uses `SecureRandom`, so it is fine for unguessable IDs.

## Common mistakes

- **MD5, SHA-1 or plain SHA-256 for passwords.** Use Argon2id or BCrypt.
- **Thinking Base64 is encryption.**
- **AES in ECB mode, or reusing a GCM nonce.**
- **Hard-coded keys** in code or config files in Git.
- **Comparing signatures with `equals()`.** Use a constant-time comparison.
- **Writing your own crypto algorithm or protocol.** Use proven libraries.
- **Disabling certificate validation** "just for testing", and forgetting it in production.
- **`java.util.Random` for tokens.** Use `SecureRandom`.

## How to answer in the interview

_Q: What is the difference between hashing and encryption?_
A: Hashing is one-way: you cannot get the original data back, so it is used for integrity checks and passwords. Encryption is two-way: with the right key, you can decrypt the data, so it is used to keep data secret. Encoding, like Base64, is neither: it only changes the format. Anyone can reverse it, so it never protects data.

_Q: How should you store passwords?_
A: I store them with a slow, salted password hash like Argon2id or BCrypt, never with MD5 or plain SHA-256. The salt makes every hash unique, so rainbow tables do not work. The cost factor makes each guess slow, so brute force is expensive. In Spring, I use the `PasswordEncoder` from Spring Security instead of writing my own.

_Q: Explain the TLS 1.3 handshake._
A: The client sends a hello with its supported ciphers and a key share. The server answers with its own key share, its certificate, and a signature that proves it owns the certificate's private key. Both sides compute the same session keys from the key shares, without sending the keys. The client checks the certificate chain and hostname, and then all traffic is encrypted with fast symmetric encryption, after only one round trip.

_Q: Symmetric vs asymmetric encryption. When do you use each?_
A: Symmetric encryption uses one shared key and is very fast, so I use it, usually AES-GCM, for the actual data. Asymmetric encryption uses a public and private key pair and is much slower. It is used for key exchange and digital signatures. Real systems like TLS combine them: asymmetric to agree on a key, then symmetric for the data.

_Q: How do you verify a webhook from a payment provider?_
A: The provider signs the request body with HMAC-SHA256 using a shared secret, and sends the signature in a header. I compute the HMAC of the raw body with the same secret and compare the two with a constant-time comparison. I also check the timestamp in the request to block replay attacks. Only then do I process the event, and I make the processing idempotent.

_Q: What is envelope encryption?_
A: The data is encrypted with a data key, and the data key is encrypted with a master key that stays inside a KMS. I store the encrypted data together with the encrypted data key. To read it, I ask the KMS to decrypt the data key. This keeps the master key safe, makes access auditable, and makes key rotation much easier.

## Words to know

| Term                     | Meaning                                                        |
| ------------------------ | -------------------------------------------------------------- |
| Hash                     | A one-way fingerprint of data.                                 |
| Salt                     | A random value added to each password before hashing.          |
| HMAC                     | A hash with a secret key; proves integrity and authenticity.   |
| Digital signature        | Proof made with a private key, checked with the public key.    |
| Symmetric key            | One key that both encrypts and decrypts.                       |
| Key pair                 | A public key and a private key that work together.             |
| Nonce / IV               | A unique value used once per encryption.                       |
| Certificate Authority    | A trusted organization that signs certificates.                |
| Forward secrecy          | Old traffic stays safe even if the server key is stolen later. |
| mTLS                     | TLS where both client and server show certificates.            |
| KMS                      | Key Management Service: stores and uses master keys safely.    |
| Key rotation             | Replacing keys regularly.                                      |
| Constant-time comparison | A comparison that takes the same time for any input.           |
