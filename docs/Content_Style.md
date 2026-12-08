# DeepDive — Content Style Guide

How every study page in `src/features/deepdive/content/` is written. Read this before writing or changing a page.

## 1. Who the reader is

- A developer whose first language is not English.
- He will answer interview questions in clear, spoken professional English.
- So the pages use the **same English he will speak in the interview**. He learns the idea and the words to say it at the same time.

## 2. Language rules

The target level is **simple professional English**: easy to say out loud, but with the words an experienced engineer uses.

- **Short sentences.** Most sentences have 15 words or fewer. Use at most one "because", "so" or "which" per sentence.
- **Everyday words.** Write "while the app is running", not "concurrently". Write "keep", not "retain". Write "use", not "utilise".
- **Keep the interview vocabulary.** Use the words interviewers listen for: trade-off, latency, throughput, bottleneck, root cause, overhead, in production, under load, scale. Add each one to "Words to know" the first time a page uses it.
- **No idioms.** Do not write "under the hood", "kicks in", "rule of thumb". Say the plain meaning.
- **Explain every new technical term the first time.** Example: "The heap is the memory where Java keeps all objects."
- **Use "you" and active voice.** "The JVM loads the class", not "The class is loaded by the JVM".
- **Short paragraphs.** At most 3 sentences. Use lists for steps and options.
- **Keep the real technical names.** `ConcurrentHashMap`, "happens-before", "G1" stay as they are.

### Example of the right level

> I choose ZGC when the service needs very short pauses, for example a low-latency API. ZGC pauses stay under 1 ms because it does most of its work while the app is running. The trade-off is more CPU usage and a bit less throughput. For a normal service I keep G1, and I only switch if the GC logs show the pauses are too long.

## 3. Page structure

Every topic page has these sections, in this order:

1. `# Title` — same as the topic title in `syllabus.ts`.
2. `## In one line` — what the topic is, in one or two sentences.
3. `## Why interviewers ask this` — 2–3 bullets.
4. **Content sections** (`##` and `###`) — the actual study material, with diagrams, tables and code.
5. `## Common mistakes` — bullets.
6. `## How to answer in the interview` — 5–8 questions. Each answer is **4–5 sentences you can say out loud**, about 30 seconds of speaking. Shape: direct answer first → how or why it works → the trade-off or when to use it → a practical example or how you would check it in production.
7. `## Words to know` — a table of the key terms with one-line meanings.

## 4. Diagrams, tables and code

- Use Mermaid diagrams for flows, layers and steps. Labels are short and plain.
- Use tables to compare things (for example, G1 vs ZGC).
- Code examples are short (under 25 lines) and have a one-line comment that says what they show.
- Java examples use Java 21+ syntax. React examples use React 19.

## 5. Accuracy

- Facts must be correct for **December 2026**: Java 25 LTS, Spring Boot 4 / Spring Framework 7, React 19, OWASP Top 10 2025.
- If something changed in a recent version, say which version.
- Numbers (pause times, sizes) are "about" or "usually" unless they are exact.
- Quiz questions link to `##` and `###` headings. Keep headings short and stable.
