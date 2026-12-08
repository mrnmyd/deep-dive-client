# Low-level design method: requirements, entities, classes, APIs, extensibility

## In one line

Low-level design (LLD) turns a small problem, like a parking lot or a library, into classes, interfaces and methods. A good method takes you from requirements to clean, extensible code in a fixed order.

## Why interviewers ask this

- Many companies have an LLD round for engineers with 3–8 years of experience. It shows how you structure real code, not just algorithms.
- Interviewers judge the process as much as the result: clear questions, clear entities and clean boundaries.
- They always add a new requirement at the end. They want to see if your design can take it without a rewrite.

## LLD and HLD

| Question      | High-level design (HLD)             | Low-level design (LLD)                       |
| ------------- | ----------------------------------- | -------------------------------------------- |
| Scope         | The whole system                    | One service or module                        |
| Main parts    | Services, databases, queues, caches | Classes, interfaces, methods, enums          |
| Main concerns | Scale, availability, data flow      | Responsibilities, extensibility, correctness |
| Output        | A box-and-arrow diagram             | A class diagram and code                     |

## The method

```mermaid
flowchart LR
  R["1. Requirements"] --> E["2. Entities"]
  E --> C["3. Classes and relations"]
  C --> A["4. APIs"]
  A --> F["5. Key flows"]
  F --> X["6. Extensibility"]
```

Spend about this much of a 45–60 minute round on each step:

| Step                  | Time          |
| --------------------- | ------------- |
| Requirements          | 5 minutes     |
| Entities and classes  | 10 minutes    |
| APIs and key flows    | 15–20 minutes |
| Code for the core     | 15 minutes    |
| Extensions and review | 5 minutes     |

## Step 1: Requirements

Ask questions until the scope is small and clear. Write the answers down where the interviewer can see them.

**Functional** questions, for a parking lot:

- Which vehicle types? Car, bike, truck?
- Are there several floors and entrances?
- How is the fee calculated? By hour, by vehicle type?
- Do we need reservations or payments, or only park and leave?

**Non-functional** questions:

- Can two entrances assign spots at the same time? (Yes, so you need thread safety.)
- Is the data in memory, or must it survive a restart?

Then say what is **out of scope**. "No reservations, no payment provider, data in memory." This keeps the round focused.

## Step 2: Entities

Find the **nouns** in the requirements. Most nouns become classes, enums or fields.

| Noun         | Becomes                               |
| ------------ | ------------------------------------- |
| Parking lot  | Class `ParkingLot`                    |
| Floor        | Class `Floor`                         |
| Spot         | Class `Spot`                          |
| Vehicle type | Enum `VehicleType` (CAR, BIKE, TRUCK) |
| Ticket       | Record `Ticket`                       |
| Fee rule     | Interface `PricingStrategy`           |

The **verbs** often become methods: park, leave, pay, find a free spot.

Not every noun needs a class. If it has no behaviour and only one value, it can be a field or an enum.

## Step 3: Classes and relations

```mermaid
classDiagram
  class ParkingLot {
    +park(Vehicle) Ticket
    +leave(Ticket) Receipt
  }
  class Floor {
    +findFreeSpot(VehicleType) Spot
  }
  class Spot {
    +tryOccupy(Vehicle) boolean
    +release()
  }
  class PricingStrategy {
    <<interface>>
    +fee(Ticket, Instant) Money
  }
  ParkingLot "1" *-- "many" Floor
  Floor "1" *-- "many" Spot
  ParkingLot --> PricingStrategy
```

### Relations

| Relation    | Meaning                                 | Example                     |
| ----------- | --------------------------------------- | --------------------------- |
| Composition | The part cannot exist without the whole | A spot belongs to one floor |
| Aggregation | The part can exist on its own           | A team has players          |
| Association | One class uses or knows another         | A ticket refers to a spot   |
| Inheritance | "Is a" relation                         | Use it rarely               |

### Rules that keep the design clean

- **One job per class** (Single Responsibility). `ParkingLot` coordinates; `Floor` finds spots; pricing lives in its own class.
- **Put behaviour next to its data.** A spot knows if it is free. Avoid a big "manager" class that does everything.
- **Prefer composition over inheritance.** Use enums or strategies for variations, not deep class trees.
- **Hide state.** Fields are private, and changes go through methods that keep the rules.

## Step 4: APIs

Write the public methods with their inputs, outputs and errors before any code.

```java
// The public contract of the parking lot
public interface ParkingService {
    Ticket park(Vehicle vehicle);        // throws NoSpotAvailableException
    Receipt leave(String ticketId);      // throws UnknownTicketException
    int freeSpots(VehicleType type);
}
```

- Use clear names and domain types, not `String` and `int` everywhere.
- Decide how errors work: exceptions for broken rules, or a result type. Use one style everywhere.
- Use **records** for simple immutable data, like `Ticket` and `Receipt`.

```java
// Immutable data carriers with Java records
public record Vehicle(String plate, VehicleType type) {}
public record Ticket(String id, Vehicle vehicle, Spot spot, Instant entryTime) {}
public record Receipt(String ticketId, Duration parked, Money fee) {}
```

## Step 5: Key flows

Walk through the main use case step by step, and check that each class has what it needs.

```mermaid
sequenceDiagram
  participant G as Entry gate
  participant L as ParkingLot
  participant F as Floor
  participant S as Spot
  G->>L: park(vehicle)
  L->>F: findFreeSpot(CAR)
  F->>S: tryOccupy(vehicle)
  S-->>F: true
  F-->>L: spot
  L-->>G: ticket
```

### Concurrency

Two entrances can pick the same free spot at the same moment. Make "take this spot" one atomic step.

```java
// Only one thread can occupy a spot: compare-and-set on the state
class Spot {
    private final AtomicReference<Vehicle> occupant = new AtomicReference<>();

    boolean tryOccupy(Vehicle vehicle) {
        return occupant.compareAndSet(null, vehicle);
    }

    void release() { occupant.set(null); }
}
```

If `tryOccupy` returns `false`, the floor tries the next free spot. No global lock is needed, so entrances do not block each other.

## Step 6: Extensibility

The interviewer will add something: "Add electric charging spots", or "Weekend prices are different". A good design changes in one place.

| New requirement             | Where it goes                                |
| --------------------------- | -------------------------------------------- |
| New pricing rule            | A new `PricingStrategy` class                |
| New vehicle type            | A new enum value and a size rule             |
| New way to pick a spot      | A `SpotSelectionStrategy`: nearest, cheapest |
| Notify when the lot is full | An observer or an event                      |

Use patterns when a change is likely:

- **Strategy** for rules that vary: pricing, spot selection.
- **Factory** when creating objects depends on input.
- **Observer** for "tell others when something happens".
- **State** when behaviour depends on a status, like a vending machine.

Say the trade-off out loud: "I added a strategy here because pricing changes often. Floors stay a simple class, because they will not vary."

## Common LLD problems

| Problem          | Core ideas to show                                    |
| ---------------- | ----------------------------------------------------- |
| Parking lot      | Spot allocation, pricing strategy, concurrency        |
| Elevator system  | State, scheduling strategy, requests from many floors |
| Vending machine  | State pattern, inventory, change calculation          |
| Library system   | Members, loans, fines, search                         |
| Splitwise        | Expense splits, balances, simplifying debts           |
| Rate limiter     | Algorithm as a strategy, thread safety                |
| Snake and ladder | Game loop, board, players, dice as an interface       |
| LRU cache        | HashMap plus doubly linked list, thread safety        |

## Common mistakes

- **Starting with code.** Without clear requirements, you design the wrong thing.
- **One "god class".** A `ParkingManager` that does everything is hard to change and test.
- **Inheritance for every variation.** `CarSpot`, `BikeSpot`, `ElectricCarSpot`… grows fast. Use enums and strategies.
- **Public mutable fields.** Anyone can break the rules. Hide state behind methods.
- **Ignoring concurrency.** Two threads take the same spot, seat or item.
- **Patterns with no reason.** Each pattern must answer a likely change.

## How to answer in the interview

_Q: How do you start a low-level design question?_
A: I start with requirements: I ask about the main use cases, the variations and whether there is concurrency. Then I say clearly what is out of scope. Next I list the nouns and turn them into classes, enums and records. Only after that do I write method signatures and then the core code.

_Q: How do you decide which nouns become classes?_
A: A noun becomes a class when it has both data and behaviour, like a spot that can be occupied and released. A noun with a fixed set of values, like vehicle type, becomes an enum. Simple immutable data, like a ticket, becomes a record. If something has no behaviour and only one value, it stays a field.

_Q: How do you keep a design extensible?_
A: I find the parts that are likely to change, like pricing rules or spot selection, and put them behind an interface. A new rule is then a new class, and tested code stays the same. I do not add interfaces for things that will not vary. I also prefer composition, so I can combine behaviours without deep inheritance.

_Q: How do you handle concurrency in an LLD round?_
A: I first find the shared state that two threads can change at once, like a free spot. Then I make the change atomic, for example with a compare-and-set on the spot. If that fails, the thread tries the next spot, so no global lock is needed. I mention the trade-off: a global lock is simpler but makes all entrances wait for each other.

_Q: When do you use inheritance in LLD?_
A: Only for a real "is a" relation where the subclass keeps all promises of the parent. For variations like vehicle types or pricing, I use enums and strategies instead. Inheritance trees grow quickly when new combinations appear. Composition keeps each class small and lets me mix behaviours.

_Q: The interviewer adds a new requirement at the end. What do you do?_
A: I first say where the change fits in the current design. If the design is good, it is one new class, like a new pricing strategy. If it touches many classes, I explain why, and what I would refactor. Interviewers want to see this reasoning more than a perfect first design.

## Words to know

| Term            | Meaning                                                         |
| --------------- | --------------------------------------------------------------- |
| LLD             | Low-level design: classes, interfaces and methods for a module. |
| HLD             | High-level design: services, data stores and how they connect.  |
| Entity          | A main thing in the problem, usually a class.                   |
| Class diagram   | A picture of classes and their relations.                       |
| Composition     | A part that cannot exist without its whole.                     |
| Association     | One class uses or refers to another.                            |
| Encapsulation   | Hiding a class's data behind its methods.                       |
| Record          | A Java class for simple immutable data.                         |
| Enum            | A type with a fixed set of values.                              |
| Strategy        | An interface for a rule that can be swapped.                    |
| Compare-and-set | An atomic "change it only if it still has the old value".       |
| Extensibility   | How easily the design takes new requirements.                   |
| Out of scope    | What you agree not to build in this round.                      |
