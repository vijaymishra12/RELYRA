# Single-controller local architecture

```mermaid
flowchart LR
  Operator -->|Bearer| Console[React / Control]
  Console -->|append| DB[(PostgreSQL)]
  Console -->|PUT revision| Gateway
  Load -->|GET /order| Gateway
  Gateway --> Stable
  Gateway --> Candidate
  Prometheus -->|scrape| Gateway
  Console -->|instant query| Prometheus
```

```mermaid
stateDiagram-v2
  READY --> APPLYING
  APPLYING --> WATCHING: exact acknowledgement
  WATCHING --> PAUSED
  PAUSED --> APPLYING: reset samples
  WATCHING --> APPLYING: increase share
  WATCHING --> SUCCESS: final stage passes
  WATCHING --> RESTORING: violation or timeout
  PAUSED --> RESTORING
  SUCCESS --> RESTORING: manual
  RESTORING --> ROLLED_BACK: acknowledged zero
  ROLLED_BACK --> APPLYING
```

```mermaid
sequenceDiagram
  actor Operator
  Operator->>Control: start with latest event id
  Control->>Gateway: confirm previous route
  Control->>DB: append APPLYING
  loop scheduled evaluation
    Control->>Gateway: idempotent revision
    Gateway-->>Control: applied config
    Control->>Prometheus: read current scrape
    Control->>DB: append transition with evidence
  end
```

```mermaid
erDiagram
  JOURNAL {
    bigint id PK
    timestamptz created
    text state
    bigint revision
    int weight
    text fault
    text reason
  }
```

The journal tail doubles as the recovery checkpoint. Each change writes intent before side effects. The gateway writes the configuration atomically and accepts identical retries. A restarted gateway loses in-memory samples. Holds are transient until a decision or timeout. Run exactly one controller. Concurrent processes would require database locking.

```mermaid
classDiagram
  Control --> Policy
  Control --> Event
  Event --> Route
  Gateway --> State
  State --> Stats
  State --> Config
```

```mermaid
flowchart TD
  A[Observe] --> B{Fresh matching samples?}
  B -->|No| C[Hold until deadline]
  B -->|Yes| D{Threshold breached?}
  D -->|Yes| E[Restore v1]
  D -->|No| F{Observation complete?}
  F -->|No| C
  F -->|Yes| G[Advance or finish]
  C -->|expired| E
```
