# Sunaar Bot RAG Pipeline

```mermaid
flowchart TD
  A["Public customer window"] --> B["Public chat API"]
  C["Internal admin window"] --> D["Internal authenticated API"]

  B --> E["Question router"]
  D --> E

  F["Public docs: showroom, FAQ, offers"] --> G["Document ingestion"]
  H["Private docs: SOP, policies, scripts"] --> G
  I["Business data: sales, stock, kitty, customers"] --> J["Structured ingestion"]

  G --> G1["Extract text"]
  G1 --> G2["Structure-aware chunking roadmap"]
  G2 --> G3["Local embeddings"]
  G3 --> G4["Vector store"]
  G2 --> G5["SQLite chunk metadata"]

  J --> J1["Column mapping"]
  J1 --> J2["SQLite analytics tables"]

  E --> K{"Question type"}
  K -->|FAQ, offer, SOP, policy| L["Hybrid retrieval roadmap: vector + keyword"]
  K -->|sales, stock, kitty, customer analysis| M["Safe analytics templates"]
  K -->|mixed| L
  K -->|mixed| M

  L --> N["Role/access filter"]
  N --> O["Retrieve chunks"]
  O --> P["Reranker roadmap"]
  P --> Q["Verified answer with citations"]

  M --> R["Read-only SQL template"]
  R --> S["Numbers from database only"]
  S --> T["Summary + assumptions + source"]

  Q --> U["Final response"]
  T --> U

  U --> V["Chat history store"]
  V --> W["Admin chat history view"]
  U --> X["Feedback: correct / incorrect / needs update"]
  X --> Y["Eval set + prompt/retrieval improvements"]
```

## Current Rules

- Public customers only access `public` documents.
- Internal users access data by role.
- Admin/manager users can review public and internal chat history.
- Business numbers come from SQLite analytics tables, not from vector search.
- Local mode uses extractive verified answers without third-party AI.

## Near-Term Improvements

- Multilingual embeddings for Hinglish/Punjabi queries.
- Hybrid retrieval: keyword/BM25 plus vector.
- Reranking before final answer.
- Data freshness sync for stock, sales, and live metal rates.
- Golden eval set of 50-100 real Sunaar questions.
