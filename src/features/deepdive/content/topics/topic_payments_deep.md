# Walkthrough: payments system (idempotency, double-charge, saga, refund, reconciliation)

## In one line

A payments system takes money from a customer through a payment provider, records it correctly, and handles refunds and disputes. Correctness matters more than speed: money must never be charged twice or lost.

## Why interviewers ask this

- Almost every product takes payments. Fintech, e-commerce and SaaS teams ask this design often.
- It tests what happens when the network fails in the middle of a call. Idempotency and unknown states are the heart of it.
- Seniors are expected to know the full life of a payment: retries, webhooks, refunds, reconciliation and audit.

## Requirements

**Functional:**

- Charge a customer for an order through a provider like Stripe or Adyen.
- Full and partial refunds.
- Receive provider events (webhooks): succeeded, refunded, disputed.
- Reconcile our records with the provider's records every day.

**Non-functional:**

- **Never charge twice** for the same order.
- **Never lose a charge**: if the card was charged, our system must know.
- Checkout can take a few seconds. Correctness comes before latency.
- Every change is recorded in an audit trail.

## The core problem

The network can lose the **response**, even when the request worked.

```mermaid
sequenceDiagram
  participant S as Our service
  participant P as Provider
  S->>P: Charge 100 EUR
  P->>P: Card is charged
  P--xS: 200 OK is lost on the way back
  Note over S: Timeout. Did it work?
  S->>P: Charge 100 EUR again
  P->>P: Card is charged a second time
```

After a timeout, the service does not know if the charge happened. A blind retry can charge twice. Giving up can lose a real charge.

Everything in this design exists to handle that gap.

## Idempotency keys

An **idempotency key** is a unique id sent with a request. If the provider sees the same key again, it returns the first result and does not charge again.

```mermaid
sequenceDiagram
  participant S as Our service
  participant P as Provider
  S->>P: Charge 100 EUR, key pay-123
  P->>P: Charge, save result under pay-123
  P--xS: Response lost
  S->>P: Charge 100 EUR, key pay-123 (retry)
  P-->>S: Same result as before, no new charge
```

- Create the key **once per payment attempt** and save it before the first call. Every retry of that attempt uses the same key.
- Use a new key only for a truly new attempt, for example after the card was clearly declined and the user tries another card.
- Stripe keeps keys for at least 24 hours. Retries must happen inside the provider's window.

### Idempotency on our own API

Our checkout API needs the same protection, because the browser or mobile app also retries.

```java
// The unique constraint on idempotency_key makes a second insert fail
@PostMapping("/payments")
PaymentView create(@RequestHeader("Idempotency-Key") String key,
                   @RequestBody @Valid PaymentRequest request) {
    try {
        Payment payment = payments.createPending(key, request);   // INSERT
        chargeQueue.send(payment.id());
        return PaymentView.of(payment);
    } catch (DuplicateKeyException e) {
        return PaymentView.of(payments.findByIdempotencyKey(key));   // replay
    }
}
```

- Insert first, and let the **unique constraint** decide. "Check, then insert" has a race: two requests both see "not found".
- Store the request body with the key. A retry with the same key but a different body is a client bug, so return `422`.

## The payment state machine

Save each state change in the database **before** and **after** every provider call.

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> AUTHORIZING: call provider
  AUTHORIZING --> REQUIRES_ACTION: 3-D Secure needed
  REQUIRES_ACTION --> AUTHORIZING: customer done
  AUTHORIZING --> AUTHORIZED: approved
  AUTHORIZING --> FAILED: declined
  AUTHORIZING --> UNKNOWN: timeout or 5xx
  UNKNOWN --> AUTHORIZED: provider says approved
  UNKNOWN --> FAILED: provider says declined
  AUTHORIZED --> CAPTURED: capture
  AUTHORIZED --> VOIDED: void
  CAPTURED --> REFUNDED: refund
```

### The UNKNOWN state

- A timeout or a `5xx` error does **not** mean the charge failed. Mark the payment `UNKNOWN`.
- Never send a new charge from `UNKNOWN`. First ask the provider what happened.
- Retry with the **same** idempotency key, or look up the payment by its reference. The provider's answer moves it to `AUTHORIZED` or `FAILED`.

```java
// A timeout is not a failure; it is UNKNOWN until the provider tells us
void charge(UUID paymentId) {
    Payment p = payments.markAuthorizing(paymentId);   // commit before the call
    try {
        ProviderResult r = provider.authorize(p.idempotencyKey(), p.amount(), p.token());
        payments.markResult(paymentId, r);              // AUTHORIZED or FAILED
    } catch (ProviderTimeoutException | ProviderServerException e) {
        payments.markUnknown(paymentId);
        resolveQueue.sendDelayed(paymentId, Duration.ofSeconds(30));
    }
}
```

Do not hold a database transaction open while you call the provider. Commit the state, make the call, then save the result in a new transaction.

## High-level design

```mermaid
flowchart LR
  C["Checkout"] --> API["Payment API"]
  API --> DB[("Postgres: payments, ledger, audit")]
  API --> Q["Charge queue"]
  Q --> W["Charge worker"]
  W --> P["Provider (Stripe, Adyen)"]
  P --> WH["Webhook receiver"]
  WH --> DB
  R["Daily reconciliation"] --> P
  R --> DB
```

| Part             | Job                                                           |
| ---------------- | ------------------------------------------------------------- |
| Payment API      | Checks the request, saves a pending payment, returns quickly  |
| Postgres         | The **source of truth** for payments, ledger and audit trail  |
| Charge worker    | Calls the provider with the idempotency key, saves the result |
| Webhook receiver | Takes provider events, checks them, and queues them           |
| Reconciliation   | Compares our records with the provider's reports every day    |

Use a relational database here. Payments need transactions, constraints and strong consistency, and the write rate is moderate.

## Authorize and capture

- **Authorize:** the bank reserves the money on the card. Nothing has moved yet.
- **Capture:** the money actually moves. Many shops capture when the order ships.
- **Void:** cancel an authorization. No money moves, so it is cheaper and cleaner than a refund.

Authorizations expire, often after about 7 days for cards. Capture before then, or authorize again.

## Webhooks

Providers send many results later, through **webhooks**: HTTP calls from the provider to your server.

```java
// Check the signature, ignore duplicates, answer fast, work later
@PostMapping("/webhooks/stripe")
ResponseEntity<Void> onEvent(@RequestHeader("Stripe-Signature") String signature,
                             @RequestBody String body) {
    Event event = webhookVerifier.verify(body, signature);   // throws if forged
    boolean isNew = processedEvents.insertIfAbsent(event.getId());
    if (isNew) eventQueue.send(event);
    return ResponseEntity.ok().build();
}
```

- **Verify the signature.** Otherwise anyone can send a fake "payment succeeded".
- **Deduplicate by event id.** Providers retry webhooks, so the same event can arrive many times.
- **Answer fast.** Return `200` within a few seconds and do the work from a queue.
- **Do not trust the order.** A "refunded" event can arrive before "succeeded". Each handler checks the current state first.

## Refunds

A refund is its own state machine, with its own idempotency key.

- Use a key like `refund-{paymentId}-{refundRequestId}`, so a retried refund request does not refund twice.
- Track the amount already refunded. A partial refund must not go above the captured amount.
- Refund in the same currency as the charge.
- Providers limit how old a charge can be for a normal refund. Older cases need a different process.

## Disputes

A **chargeback** (dispute) is when the customer asks their bank to reverse a charge. The provider tells you by webhook.

- Move the payment to `DISPUTED` and record the amount on hold.
- Collect evidence, like delivery proof, before the deadline.
- If you win, the money returns. If you lose, record the loss in the ledger.

## Ledger

Keep money movements in a **double-entry ledger**. Every movement is written as two entries, one debit and one credit, that add up to zero.

| Entry | Account             | Debit  | Credit |
| ----- | ------------------- | ------ | ------ |
| 1     | Customer receivable | 100.00 |        |
| 1     | Revenue             |        | 100.00 |

- The ledger is **append-only**: never update or delete an entry. Fix mistakes with a new reversing entry.
- If the sum of all entries is not zero, there is a bug. This makes errors easy to find.

## Reconciliation

**Reconciliation** compares your records with the provider's records and finds every difference.

1. Each day, download the provider's settlement report.
2. Match each line to a payment by provider reference.
3. Flag differences: missing on our side, missing on theirs, or a different amount or state.
4. Send differences to a review queue. Do not "fix" them automatically without rules.

It catches lost webhooks, stuck `UNKNOWN` payments and bugs. The mismatch rate should be close to zero, so alert when it rises.

## Money and cards

### Money in code

- Never use `double` for money. `0.1 + 0.2` is not exactly `0.3` in floating point.
- Store amounts as integer **minor units** (cents) with a currency code, or as `BigDecimal`.
- Remember that some currencies, like JPY, have no minor unit.

### PCI DSS

**PCI DSS** is the security standard for card data. The current version is 4.0.1.

- Do not let card numbers touch your servers. Use the provider's hosted fields or payment page, like Stripe Elements.
- The browser sends the card to the provider and gets a **token** back. Your server only sees the token.
- This keeps you in the smallest scope, often SAQ A. Storing card numbers yourself puts your whole system in full scope.

### Strong customer authentication

- In Europe, PSD2 requires **strong customer authentication** for many online card payments.
- **3-D Secure 2** does this: the bank may ask the customer to confirm in their banking app.
- The provider answers "requires action". The payment waits in `REQUIRES_ACTION` until the customer finishes.

## Payments inside a saga

Checkout touches several services: stock, payment and shipping. Use a **saga** with compensating steps.

```mermaid
flowchart LR
  A["Reserve stock"] --> B["Authorize payment"]
  B --> C["Create shipment"]
  C --> D["Capture payment"]
  B -.->|fails| X["Release stock"]
  C -.->|fails| Y["Void authorization, release stock"]
```

Authorize early and capture late. Then most failures can be fixed with a void, not a refund.

## Common mistakes

- **No idempotency key.** A timeout plus a retry charges the customer twice.
- **Treating a timeout as a failure.** The charge may have worked. Mark it `UNKNOWN` and check.
- **Check-then-insert for idempotency.** Two requests race; use a unique constraint.
- **Holding a database transaction during the provider call.** Slow calls block connections and locks.
- **Unsigned or non-deduplicated webhooks.** Fake or repeated events change payment state.
- **Using `double` for amounts.** Rounding errors appear in real money.
- **Card numbers on your servers.** Your whole system enters full PCI scope.
- **No daily reconciliation.** Small differences pile up unnoticed.

## How to answer in the interview

_Q: How do you prevent double charges?_
A: Every charge carries an idempotency key that we save before the first call, and every retry uses the same key. A timeout moves the payment to `UNKNOWN`, and we check with the provider before doing anything else. Our own API also takes an idempotency key, protected by a unique constraint. A daily reconciliation job catches anything the first two layers miss.

_Q: What do you do with a payment stuck in UNKNOWN?_
A: I never send a new charge for it. A worker retries the same request with the same idempotency key, or looks the payment up by our reference. The provider's answer moves it to authorized or failed. If it stays unknown too long, it goes to a review queue and an alert fires.

_Q: Why is a timeout not the same as a failure?_
A: The provider may have charged the card, and only the response was lost. If I mark it failed, the customer may pay again, or we may ship nothing for a real charge. So a timeout means "result unknown". The idempotency key lets me ask again safely.

_Q: How do you handle webhooks safely?_
A: First I verify the signature, so nobody can fake an event. Then I store the event id with a unique constraint, so retries from the provider are ignored. I return `200` quickly and do the real work from a queue. Handlers check the current state, because events can arrive out of order.

_Q: Why authorize first and capture later?_
A: Authorization only reserves the money, so if something fails before shipping, I can void it. A void moves no money, and the customer sees no charge and refund. I capture when the order ships, before the authorization expires. This keeps refunds and support tickets low.

_Q: How do you keep PCI DSS scope small?_
A: Card numbers never reach our servers. The browser sends them straight to the provider through hosted fields, and we only get a token. We store and use the token for charges. That keeps us in the smallest scope, instead of putting the whole system under full PCI DSS.

_Q: What is reconciliation, and why run it every day?_
A: Reconciliation matches our payment records with the provider's settlement report, line by line. It finds lost webhooks, payments stuck in a wrong state and plain bugs. Running it daily keeps the differences small and easy to fix. I track the mismatch rate as a metric and alert when it rises.

_Q: How do you store money amounts?_
A: I never use floating point, because it cannot represent many decimal values exactly. I store integer minor units, like cents, together with the currency code. In Java, I use `long` minor units or `BigDecimal` with a fixed scale. I also handle currencies like JPY that have no minor unit.

## Words to know

| Term                | Meaning                                                             |
| ------------------- | ------------------------------------------------------------------- |
| Payment provider    | A company like Stripe or Adyen that talks to card networks for you. |
| Idempotency key     | A unique id that makes a retried request safe.                      |
| Double charge       | Taking money twice for the same order.                              |
| State machine       | A fixed set of states and the allowed moves between them.           |
| UNKNOWN state       | We do not know yet if the charge happened.                          |
| Authorize / capture | Reserve the money / actually move it.                               |
| Void                | Cancel an authorization before capture.                             |
| Webhook             | An HTTP call from the provider to tell you about an event.          |
| Chargeback          | A customer's bank reverses a charge.                                |
| Double-entry ledger | Every money movement is written as a debit and a matching credit.   |
| Reconciliation      | Matching your records with the provider's records.                  |
| Minor units         | The smallest unit of a currency, like cents.                        |
| PCI DSS             | The security standard for handling card data.                       |
| Token               | A safe stand-in for a card number, issued by the provider.          |
| 3-D Secure          | A check where the bank asks the customer to confirm a payment.      |
| Audit trail         | A record of every change that is never edited or deleted.           |
