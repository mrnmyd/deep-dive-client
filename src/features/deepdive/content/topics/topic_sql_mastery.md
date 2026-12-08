# SQL: joins, subqueries, CTEs, window functions, indexing, EXPLAIN

## In one line

SQL is how you read and change data in relational databases like PostgreSQL and MySQL. Interviews test if you can write correct queries and make slow queries fast.

## Why interviewers ask this

- Almost every interview has at least one live SQL question, like "find the second highest salary".
- Slow queries are one of the most common causes of slow APIs in production.
- At 4–6 years, interviewers expect you to read an `EXPLAIN` plan and design the right index.

## How a query runs (logical order)

You write `SELECT` first, but the database processes the parts in this order:

```mermaid
flowchart LR
  F["FROM + JOIN"] --> W["WHERE"] --> G["GROUP BY"] --> H["HAVING"] --> S["SELECT"] --> D["DISTINCT"] --> O["ORDER BY"] --> L["LIMIT / OFFSET"]
```

- This explains why you **cannot use a `SELECT` alias in `WHERE`**: `WHERE` runs before `SELECT`.
- `WHERE` filters **rows** before grouping. `HAVING` filters **groups** after grouping.

```sql
-- Customers with more than 5 paid orders in 2026.
SELECT customer_id, COUNT(*) AS paid_orders
FROM orders
WHERE status = 'PAID' AND created_at >= '2026-01-01'   -- filter rows
GROUP BY customer_id
HAVING COUNT(*) > 5;                                     -- filter groups
```

## Joins

| Join         | Returns                                                               |
| ------------ | --------------------------------------------------------------------- |
| `INNER JOIN` | Only rows that match on both sides                                    |
| `LEFT JOIN`  | All rows from the left table, plus matches (or `NULL`) from the right |
| `RIGHT JOIN` | All rows from the right table, plus matches from the left             |
| `FULL JOIN`  | All rows from both sides, with `NULL` where there is no match         |
| `CROSS JOIN` | Every combination of rows (rows × rows)                               |
| Self join    | A table joined with itself, like employee and manager                 |

```sql
-- Customers who never placed an order (anti-join).
SELECT c.id, c.name
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.id IS NULL;
```

### Common join trap

- A condition on the right table in `WHERE` turns a `LEFT JOIN` into an `INNER JOIN`, because the `NULL` rows are filtered out.
- Put that condition in the `ON` clause instead: `LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID'`.

### Join explosion

- Joining two one-to-many tables (for example orders → items and orders → payments) multiplies the rows.
- Then `SUM` and `COUNT` give wrong, too-large numbers. Aggregate each child table in a subquery first, then join.

## NULL rules

- `NULL` means "unknown". `NULL = NULL` is **not true**. Use `IS NULL` and `IS NOT NULL`.
- `COUNT(*)` counts rows. `COUNT(column)` counts only non-null values.
- **The `NOT IN` trap**: if the subquery returns any `NULL`, `NOT IN` returns no rows. Use `NOT EXISTS` instead.
- `COALESCE(discount, 0)` replaces `NULL` with a default.

## Subqueries and CTEs

```sql
-- CTE: a named temporary result. Easier to read than nested subqueries.
WITH monthly AS (
    SELECT customer_id, DATE_TRUNC('month', created_at) AS month, SUM(amount) AS total
    FROM orders
    GROUP BY customer_id, DATE_TRUNC('month', created_at)
)
SELECT * FROM monthly WHERE total > 10000;
```

- A **correlated subquery** runs once per outer row. It can be slow; a join or window function is often better.
- `EXISTS` stops at the first match, so it is good for "is there any…" checks.
- A **recursive CTE** walks a tree, like an org chart or category hierarchy.

```sql
-- All employees under manager 1, at any depth.
WITH RECURSIVE team AS (
    SELECT id, manager_id, name FROM employees WHERE id = 1
    UNION ALL
    SELECT e.id, e.manager_id, e.name
    FROM employees e JOIN team t ON e.manager_id = t.id
)
SELECT * FROM team;
```

## Window functions

A **window function** calculates over a group of rows, but **keeps every row**. `GROUP BY` collapses rows; a window function does not.

```sql
-- Rank employees by salary inside each department.
SELECT name, department, salary,
       ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC) AS rn,
       RANK()       OVER (PARTITION BY department ORDER BY salary DESC) AS rnk,
       DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS drnk
FROM employees;
```

| Salaries | `ROW_NUMBER` | `RANK` | `DENSE_RANK` |
| -------- | ------------ | ------ | ------------ |
| 100      | 1            | 1      | 1            |
| 90       | 2            | 2      | 2            |
| 90       | 3            | 2      | 2            |
| 80       | 4            | 4      | 3            |

Other useful window functions:

- `LAG(amount)` / `LEAD(amount)`: the previous or next row's value. Good for "change since last month".
- `SUM(amount) OVER (ORDER BY day)`: running total.
- `AVG(amount) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)`: 7-day moving average.

## Classic interview queries

```sql
-- 1. Second highest salary (handles ties, returns NULL if none).
SELECT MAX(salary) FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);

-- 2. Nth highest salary per department (N = 2).
SELECT department, name, salary FROM (
    SELECT *, DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS r
    FROM employees
) t WHERE r = 2;

-- 3. Find duplicate emails.
SELECT email, COUNT(*) FROM users GROUP BY email HAVING COUNT(*) > 1;

-- 4. Delete duplicates, keep the lowest id (PostgreSQL).
DELETE FROM users u USING users d
WHERE u.email = d.email AND u.id > d.id;
```

## DELETE vs TRUNCATE vs DROP

| Command    | What it does                              | `WHERE` | Speed               | Rollback                       |
| ---------- | ----------------------------------------- | ------- | ------------------- | ------------------------------ |
| `DELETE`   | Removes rows, one by one                  | Yes     | Slow for big tables | Yes                            |
| `TRUNCATE` | Removes all rows at once                  | No      | Fast                | Yes in PostgreSQL, no in MySQL |
| `DROP`     | Removes the whole table and its structure | No      | Fast                | Yes in PostgreSQL, no in MySQL |

## Indexing

An **index** is a separate sorted structure that helps the database find rows without reading the whole table. Most indexes are **B-trees**.

- Without an index, the database does a **full table scan**: O(n).
- With a B-tree index, it finds a row in O(log n).

### Composite index column order

For an index on `(customer_id, status, created_at)`, the **leftmost prefix rule** applies:

| Query filters on                               | Uses the index?                       |
| ---------------------------------------------- | ------------------------------------- |
| `customer_id`                                  | Yes                                   |
| `customer_id` and `status`                     | Yes                                   |
| `customer_id`, `status`, range on `created_at` | Yes                                   |
| `status` only                                  | Usually no (missing the first column) |
| `customer_id` and `created_at`                 | Partly (only `customer_id`)           |

- Put **equality** columns first, and the **range** column (`>`, `<`, `BETWEEN`) last.

### Covering index

- If the index has all the columns the query needs, the database reads only the index. This is an **index-only scan**, and it is very fast.
- PostgreSQL: `CREATE INDEX ON orders (customer_id) INCLUDE (total);`

### When the index is not used

- A function on the column: `WHERE LOWER(email) = ?`. Fix: an expression index on `LOWER(email)`.
- A leading wildcard: `LIKE '%gmail.com'`.
- A type mismatch, like comparing a text column with a number.
- Low selectivity: if the query matches most rows, a full scan is cheaper.
- `OR` across different columns can prevent index use.

### Index types (PostgreSQL)

| Type    | Good for                                                      |
| ------- | ------------------------------------------------------------- |
| B-tree  | Equality, ranges, sorting (default)                           |
| Hash    | Equality only                                                 |
| GIN     | JSONB, arrays, full-text search                               |
| Partial | A subset of rows: `WHERE status = 'PENDING'`                  |
| BRIN    | Huge tables where data is naturally ordered, like time-series |

### The cost of indexes

- Every insert, update and delete must also update every index, so **writes get slower**.
- Indexes use disk and memory.
- Do not index everything. Index the columns used in frequent `WHERE`, `JOIN` and `ORDER BY` clauses, and remove unused indexes.

## EXPLAIN

```sql
-- Show the real plan, with timings, for a slow query
EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 20;
```

- `EXPLAIN` shows the **plan** the database will use. `EXPLAIN ANALYZE` runs the query and shows real times and row counts.
- Read the plan from the **innermost** step outward.

| Plan node       | Meaning                                                       |
| --------------- | ------------------------------------------------------------- |
| Seq Scan        | Reads the whole table                                         |
| Index Scan      | Uses the index, then reads the table rows                     |
| Index Only Scan | Answers from the index alone                                  |
| Nested Loop     | For each outer row, look up inner rows. Good for small inputs |
| Hash Join       | Builds a hash table of one side. Good for large joins         |
| Sort            | Sorting in memory, or on disk if too big                      |

- Red flags: a `Seq Scan` on a big table, a big gap between **estimated** and **actual** rows (statistics may be old; run `ANALYZE`), and sorts that spill to disk.

## Locking and MVCC

### MVCC

- PostgreSQL and MySQL InnoDB use **MVCC (Multi-Version Concurrency Control)**.
- An update creates a **new version** of the row. Readers see a consistent snapshot and **do not block writers**, and writers do not block readers.
- In PostgreSQL, old row versions stay until **VACUUM** cleans them. Autovacuum does this; if it falls behind, tables grow (**bloat**) and queries slow down.

### Row locks

- Two writers on the **same row** still conflict: the second one waits until the first commits.
- `SELECT ... FOR UPDATE` locks rows you plan to change. Other writers wait.
- `SELECT ... FOR UPDATE SKIP LOCKED` skips rows that are already locked. This is a simple way to build a **job queue** in SQL: each worker takes different rows.

### Deadlocks

- Transaction A locks row 1 then wants row 2; B locks row 2 then wants row 1.
- The database detects this and kills one transaction with an error. Your code should **retry** it.
- Prevent it by updating rows in a consistent order, like by ID.

## Normalization (short)

- **1NF**: one value per column, no repeating groups.
- **2NF**: every column depends on the whole primary key.
- **3NF**: no column depends on another non-key column.
- Normalize for clean data. **Denormalize** on purpose for read-heavy reports, and accept the extra work of keeping copies in sync.

## Common mistakes

- **Using a `SELECT` alias in `WHERE`.** It does not exist yet at that step.
- **Filtering the right table of a `LEFT JOIN` in `WHERE`.** It becomes an inner join.
- **`NOT IN` with a subquery that can return `NULL`.** Use `NOT EXISTS`.
- **Functions on indexed columns in `WHERE`.** The index cannot be used.
- **Wrong column order in a composite index.**
- **`SELECT *` in production queries.** It prevents index-only scans and sends unneeded data.
- **Large `OFFSET` pagination.** The database still reads all skipped rows.

## How to answer in the interview

_Q: How do you find the second highest salary?_
A: The simple way is `SELECT MAX(salary)` where salary is less than the overall maximum. It handles ties and returns `NULL` if there is no second value. For the Nth highest, or per department, I use `DENSE_RANK()` in a subquery and filter on the rank. I use `DENSE_RANK` so that equal salaries share the same rank.

_Q: What is the difference between `WHERE` and `HAVING`?_
A: `WHERE` filters individual rows before grouping, so it cannot use aggregates like `COUNT`. `HAVING` filters groups after `GROUP BY`, so it can. For performance, I filter as much as possible in `WHERE`. That reduces the rows before the grouping work starts.

_Q: How do you decide the column order in a composite index?_
A: An index works from left to right, so a query must filter on the first column to use it. I put the columns used with equality first, and a range column like a date last. I also check the most frequent queries, because one well-designed index can serve several of them. Then I confirm with `EXPLAIN ANALYZE`.

_Q: A query is slow. How do you investigate?_
A: First I run `EXPLAIN ANALYZE` to see the real plan and timings. I look for sequential scans on large tables, a big difference between estimated and actual rows, and sorts on disk. Usually the fix is a better index, rewriting the query, or updating statistics. I also check that the query does not run many times in a loop from the application, like an N+1 problem.

_Q: What is the difference between `ROW_NUMBER`, `RANK` and `DENSE_RANK`?_
A: All three number rows in a window, but they handle ties differently. `ROW_NUMBER` always gives unique numbers, even for ties. `RANK` gives ties the same number and then skips, like 1, 2, 2, 4. `DENSE_RANK` gives ties the same number without gaps, like 1, 2, 2, 3.

_Q: What is MVCC?_
A: MVCC means the database keeps several versions of a row. When a transaction updates a row, it creates a new version, and other transactions still read the old committed version. So readers and writers do not block each other, which is good for concurrency. In PostgreSQL, old versions are cleaned later by VACUUM.

## Words to know

| Term            | Meaning                                                             |
| --------------- | ------------------------------------------------------------------- |
| Anti-join       | Find rows with no match in another table.                           |
| CTE             | Common Table Expression: a named subquery with `WITH`.              |
| Window function | A calculation over related rows that keeps every row.               |
| Index           | A sorted structure that helps find rows fast.                       |
| Composite index | An index on several columns.                                        |
| Covering index  | An index that has all columns the query needs.                      |
| Selectivity     | How few rows a filter matches. High selectivity = good for indexes. |
| Execution plan  | The steps the database chooses to run a query.                      |
| MVCC            | Keeping several row versions so readers and writers do not block.   |
| Deadlock        | Two transactions wait for each other's locks.                       |
| Bloat           | Wasted space from old row versions that are not cleaned up.         |
| Denormalization | Copying data on purpose to make reads faster.                       |
