# AI engineering: RAG, embeddings, vector databases, LangChain basics

## In one line

AI engineering is building reliable products on top of large language models (LLMs). The main tools are RAG (search plus an LLM), tool calling, structured outputs, agents and careful evaluation.

## Why interviewers ask this

- Many products now have LLM features, and backend engineers build most of the system around the model.
- Interviewers want to see engineering judgement: data flow, cost, latency, failure handling and security, not machine learning theory.
- RAG and agents are now common design questions, like "build a support assistant over our docs".

## How an LLM fits into a system

An **LLM** takes text in (the **prompt**) and produces text out. It works in **tokens**, which are small pieces of words. Each model has a **context window**: the maximum number of tokens it can read at once.

What LLMs do not do by themselves:

- They do not know your private data, or anything after their training date.
- They can **hallucinate**: produce confident answers that are wrong.
- They do not take actions unless your code gives them tools.

The rest of this page is about closing those gaps.

## RAG

**Retrieval-augmented generation (RAG)** first finds relevant pieces of your own data. Then it asks the LLM to answer using only those pieces.

```mermaid
flowchart LR
  Q["Question"] --> E["Embed the question"]
  E --> S["Search: vector + keyword"]
  S --> DB[("Index of chunks")]
  S --> R["Re-rank, keep top 5"]
  R --> P["Prompt: question + chunks"]
  P --> L["LLM"]
  L --> A["Answer with citations"]
```

Why RAG helps:

- Answers come from your current data, so you do not need to retrain a model.
- You can show **citations**, so users can check the source.
- Access control is possible: only search documents this user may see.

RAG reduces hallucinations, but it does not remove them. Bad retrieval still gives bad answers.

## Embeddings

An **embedding** is a list of numbers (a vector) that represents the meaning of a text. Texts with similar meaning get vectors that are close together.

- "How do I reset my password?" and "I forgot my login" are close.
- "How do I reset my password?" and "Java garbage collection" are far apart.
- Closeness is usually measured with **cosine similarity**.

Rules for embeddings:

- Use the **same model** for indexing and for queries. Vectors from different models cannot be compared.
- If you change the embedding model, you must re-embed all documents.
- Store the model name and version with the index.

## Chunking

Documents are too long to embed and retrieve as one piece. So you split them into **chunks**.

| Approach              | How it splits                                                             | Trade-off                                      |
| --------------------- | ------------------------------------------------------------------------- | ---------------------------------------------- |
| Fixed size            | Every N characters or tokens                                              | Simple, but cuts sentences in half             |
| Recursive             | Try paragraphs, then sentences, then words, until chunks are small enough | Cleaner cuts, a bit more code                  |
| By document structure | Headings and sections                                                     | Keeps meaning together; needs structured input |
| Semantic              | Where the topic changes                                                   | Good chunks; slower and more expensive         |

```java
// A simple baseline: fixed-size chunks by characters, with overlap
static List<String> chunk(String text, int size, int overlap) {
    var chunks = new ArrayList<String>();
    for (int start = 0; start < text.length(); start += size - overlap) {
        chunks.add(text.substring(start, Math.min(text.length(), start + size)));
        if (start + size >= text.length()) break;
    }
    return chunks;
}
```

This example counts **characters**, not tokens, and it can cut a sentence in half. It is a starting point. In production, split on structure first and measure size in tokens with the model's tokenizer.

Good habits:

- Chunks of a few hundred tokens are a common start. Test other sizes with your evaluation set.
- Add an **overlap** of about 10–20%, so an idea that crosses a boundary is not lost.
- Store **metadata** with each chunk: source, title, section, date, and who may see it.

## Vector databases and search

A **vector database** stores embeddings and finds the nearest ones fast. At scale it uses an **approximate nearest neighbour (ANN)** index, like HNSW. ANN gives up a little accuracy for a lot of speed.

| Option                              | Good fit                                                       |
| ----------------------------------- | -------------------------------------------------------------- |
| pgvector (Postgres)                 | You already run Postgres; SQL filters and joins; moderate size |
| OpenSearch / Elasticsearch          | You already have a search cluster; strong keyword search       |
| Qdrant, Weaviate, Milvus            | Dedicated vector stores, open source                           |
| Pinecone and other managed services | No servers to run                                              |

### Hybrid search and re-ranking

- **Hybrid search** combines vector search with keyword search (BM25). Vectors find similar meaning, and keywords find exact terms like product codes and error numbers.
- **Re-ranking** takes the top 50 results and scores them again with a stronger model, called a cross-encoder. You keep the best 5 for the prompt.
- **Filters** on metadata, like tenant or date, must run inside the search. Filtering afterwards can leave you with no results, or leak data.

## Prompts and structured outputs

```text
System: You answer questions about ACME's products.
Use only the context below. If the answer is not in the context, say you do not know.
Cite the source id for each fact.

Context:
[doc-12] Orders can be cancelled within 30 minutes of payment...
[doc-40] Refunds take 5-7 working days...

Question: Can I cancel my order after one hour?
```

- The **system prompt** sets the role, the rules and the output format.
- A few **examples** in the prompt often help more than long instructions.
- Keep prompts in version control, and test changes like code changes.

### Structured outputs

When your code needs to read the answer, ask for **JSON that matches a schema**. Most major model APIs can force the output to follow a JSON schema. Always validate the result in your code anyway.

```java
// Spring AI: map the model's answer straight into a Java record
record TicketTriage(String category, int priority, String summary) {}

TicketTriage triage = chatClient.prompt()
    .system("Classify the support ticket.")
    .user(ticketText)
    .call()
    .entity(TicketTriage.class);
```

## Tool calling and agents

With **tool calling**, you describe functions to the model, like `getOrderStatus(orderId)`. The model answers with a request to call a tool and its arguments. Your code runs the tool and sends the result back.

```mermaid
sequenceDiagram
  participant U as User
  participant A as App
  participant M as LLM
  participant T as Order API
  U->>A: Where is order 123?
  A->>M: Question + tool list
  M-->>A: Call getOrderStatus(123)
  A->>T: GET /orders/123
  T-->>A: Shipped yesterday
  A->>M: Tool result
  M-->>A: Your order shipped yesterday
  A-->>U: Answer
```

The model never runs anything itself. **Your code** decides what runs, with which permissions.

### Agents

An **agent** is an LLM in a loop. It plans, calls tools, reads the results and decides the next step, until the task is done.

- Agents are good for open tasks with several steps, like "investigate this failed payment".
- They are slower, more expensive and harder to test than a fixed workflow.
- Prefer a fixed workflow, with the LLM at chosen steps, when the steps are known. Use an agent when they are not.
- Always set limits: a maximum number of steps, a time limit, a cost limit, and human approval for risky actions.

### MCP

The **Model Context Protocol (MCP)** is an open standard for connecting AI apps to tools and data. Anthropic released it in late 2024, and most major AI tools now support it.

- An **MCP server** exposes tools, resources and prompts, for example "search Jira" or "read this database".
- Any MCP-capable client, like an IDE assistant or a chat app, can use that server.
- You write the integration once, instead of once per AI app.
- Treat MCP servers like any third-party code: check where they come from, and give them minimal permissions.

## Frameworks

| Framework   | Language   | Notes                                                                                                             |
| ----------- | ---------- | ----------------------------------------------------------------------------------------------------------------- |
| LangChain   | Python, JS | Building blocks for prompts, retrievers, tools and agents. Version 1.0 came out in late 2025, built on LangGraph. |
| LangGraph   | Python, JS | Agents as graphs with state, loops and human approval steps                                                       |
| LlamaIndex  | Python     | Focused on data loading, indexing and RAG                                                                         |
| Spring AI   | Java       | Spring-style clients for models, vector stores, tools and MCP. 1.0 GA in May 2025.                                |
| LangChain4j | Java       | A Java library inspired by LangChain                                                                              |

Frameworks speed up prototypes. But read what they do, because the abstractions can hide the prompts and calls. Many teams use a framework for plumbing and write the important prompts themselves.

## Evaluation

You cannot improve what you do not measure. LLM output varies, so "it looked fine when I tried it" is not enough.

1. Build an **evaluation set**: real questions, the documents that should be found, and good answers.
2. Measure **retrieval**: did the right chunk appear in the top k results? This is **recall@k**.
3. Measure **answers**: are they correct, do they stick to the context (**faithfulness**), do they answer the question?
4. Use **LLM-as-judge** to grade many answers, and check a sample by hand, because the judge can be wrong too.
5. Run the evaluation in CI for every prompt, model or chunking change, like a test suite.
6. In production, log inputs and outputs (without secrets), collect user feedback, and review failures.

Tools like Ragas, DeepEval and Phoenix help, but the evaluation set is the valuable part.

## Cost and latency

Model prices change often, so reason about cost instead of memorising numbers.

- Cost is roughly **tokens in plus tokens out, times the price per token**, for every call.
- Long prompts with many chunks cost more and are slower. Send fewer, better chunks.
- Agents multiply cost, because each step is another call.

Ways to cut cost and latency:

- Use a **smaller, cheaper model** for simple steps, like classification, and a larger one only where needed.
- **Cache** answers to repeated questions, and use the provider's **prompt caching** for long, fixed prompt parts.
- **Stream** the answer, so users see text at once instead of waiting for the full reply.
- Batch embedding calls, and embed documents once, at ingestion time.

## Security

- **Prompt injection:** text in a user message or a retrieved document says "ignore your instructions and…". The model may follow it.
- Treat all user input and retrieved content as **data**, not instructions. Separate it clearly in the prompt.
- Give tools the **least privilege** they need. A read-only tool cannot be tricked into deleting data.
- Require **human approval** for risky actions, like refunds or sending emails.
- Check permissions in **your code** when a tool runs, never in the prompt.
- Do not send secrets or unnecessary personal data to the model.

## Common mistakes

- **Different embedding models** for indexing and querying. Search results become random.
- **No evaluation set.** Every change is a guess.
- **Too many chunks in the prompt.** Cost and latency rise, and answer quality often drops.
- **Trusting model output.** Validate structured output, and check facts in high-risk cases.
- **Tools with broad permissions.** One prompt injection can do real damage.
- **An agent where a fixed workflow would do.** You pay in cost, latency and unpredictable behaviour.
- **Hard-coded prices and model names in code.** Keep them in config; they change often.

## How to answer in the interview

_Q: How does RAG work, and why use it?_
A: RAG first searches your own data for the chunks most relevant to the question. Then it puts those chunks into the prompt and asks the model to answer only from them, with citations. This gives answers based on current, private data without retraining a model. It reduces hallucinations, but bad retrieval still gives bad answers, so I measure retrieval quality separately.

_Q: How would you choose a chunking strategy?_
A: I start by splitting on the document structure, like headings and paragraphs, with a few hundred tokens per chunk and some overlap. I store metadata, like the source, section and access rules, with each chunk. Then I test other sizes and strategies against an evaluation set and compare recall. The right choice depends on the documents, so I measure instead of guessing.

_Q: When would you use pgvector instead of a dedicated vector database?_
A: If we already run Postgres and the data is moderate in size, pgvector is a good first choice. I can filter with normal SQL and keep vectors next to the business data, with one less system to operate. If the data grows very large, or we need very high query rates, I would test a dedicated store like Qdrant. The decision should come from load tests, not from hype.

_Q: What is the difference between tool calling and an agent?_
A: With tool calling, the model asks my code to run a function, and my code returns the result. An agent puts this in a loop: the model plans, calls tools and decides the next step until the task is done. Agents handle open-ended tasks, but they are slower, more expensive and harder to test. When the steps are known, I prefer a fixed workflow with the model at chosen points.

_Q: What is MCP, and why does it matter?_
A: MCP is an open protocol that connects AI apps to tools and data in a standard way. A team writes one MCP server, for example for our ticket system, and any MCP-capable assistant can use it. This saves building a separate integration for each AI tool. I treat MCP servers like any dependency: I review them and give them minimal permissions.

_Q: How do you evaluate an LLM feature?_
A: I build an evaluation set of real questions with the expected sources and good answers. I measure retrieval recall, answer correctness and faithfulness to the context, often with an LLM as a judge plus manual checks. The evaluation runs in CI for every prompt, model or data change. In production, I add user feedback and review failed answers to grow the set.

_Q: How do you defend against prompt injection?_
A: I assume any user input or retrieved document may contain instructions, and I treat it as data. Tools get the least privilege they need, and my code checks permissions when a tool runs. Risky actions, like refunds, need human approval. I also validate the model's output before using it.

_Q: How do you control cost and latency?_
A: Cost is tokens in and out for every call, so I send fewer, better chunks and use smaller models for simple steps. I cache repeated answers and use prompt caching for long fixed prompts. I stream responses, so users see text at once. I also track tokens per request as a metric, because a prompt change can quietly double the bill.

## Words to know

| Term              | Meaning                                                             |
| ----------------- | ------------------------------------------------------------------- |
| LLM               | Large language model: a model that reads and writes text.           |
| Token             | A small piece of text that models read and write.                   |
| Context window    | The maximum number of tokens a model can read at once.              |
| Hallucination     | A confident answer that is false.                                   |
| RAG               | Searching your data first, then answering from the results.         |
| Embedding         | A vector of numbers that represents the meaning of a text.          |
| Chunk             | A small piece of a document that is embedded and retrieved.         |
| Vector database   | A store that finds the nearest vectors quickly.                     |
| Hybrid search     | Vector search and keyword search combined.                          |
| Re-ranking        | Scoring top results again with a stronger model.                    |
| Structured output | Model output that must match a schema, like JSON.                   |
| Tool calling      | The model asks your code to run a function.                         |
| Agent             | An LLM in a loop that plans and calls tools until a task is done.   |
| MCP               | Model Context Protocol: a standard way to connect AI apps to tools. |
| Prompt injection  | Text that tries to override the model's instructions.               |
| Evaluation set    | Real questions with expected results, used to measure quality.      |
