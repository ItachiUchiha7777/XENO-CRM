# Xeno Mini CRM & AI Campaign Copilot

A premium, AI-native Customer Relationship Management (CRM) dashboard designed for intelligent marketing and shopper engagement. This platform lets marketers segment customers using natural language, draft personalized template dispatches, trigger multi-channel mock campaigns, and monitor message delivery loops in real time.

## 🏗️ Architecture & Component Flow

The monorepo contains three decoupled services communicating over HTTP:

```mermaid
flowchart TD
    CRM_FE[CRM Frontend: React + Tailwind + Vite] <-->|Rest APIs / Proxy| CRM_BE[CRM Backend: Express.js + SQLite]
    CRM_BE -->|1. Dispatch Send API| Channel_Sim[Channel Simulator: Express.js]
    Channel_Sim -->|2. Fast 202 Response| CRM_BE
    Channel_Sim -.->|3. Async Webhook Callbacks| CRM_BE
    Channel_Sim <-->|Visualize Log Streams| Sim_UI[Simulator Activity UI]
```

1. **CRM Frontend (Vite + React)**: A sleek dark-themed workspace presenting marketing insights, shopper database grids, manual segment builder inputs, and an interactive **AI Copilot chat interface**. Runs on Port `5173`.
2. **CRM Backend (Express.js + SQLite)**: Hosts data-access controllers, compiles target customer lists dynamically using database filters, handles campaigns, and listens for gateway feedback on a webhook receiver. Runs on Port `5000`.
3. **Channel Simulator Service (Express.js)**: Simulates transmission delays, random delivery dropouts, and engagement behavior (opens, clicks). It returns an immediate `202 Accepted` status, queuing callbacks to run asynchronously. Runs on Port `5001`.

---

## ⚡ Setup & Quickstart

Make sure Node.js (v18+) is installed.

### 1. Install dependencies
From the **root folder**, execute:
```bash
npm run install-all
```
*Note: The installer uses custom flags redirecting the cache directory to the local drive to avoid common system directory lockups.*

### 2. Configure Environment variables
Create a `.env` file in the `crm-backend/` folder (we have pre-seeded a default local configuration):
```env
PORT=5000
CHANNEL_SERVICE_URL=http://localhost:5001
GEMINI_API_KEY=your_gemini_api_key_here
```
> [!TIP]
> **Dual AI Intelligence**: If `GEMINI_API_KEY` is omitted, the copilot will automatically fall back to an offline rule-based NLP match engine, allowing the campaign parser to function out-of-the-box.

### 3. Run the application
Run the following orchestrator command from the root directory to launch the Frontend, Backend, and Simulator concurrently:
```bash
npm run dev
```

Visit the services:
- **CRM Dashboard**: [http://localhost:5173](http://localhost:5173)
- **Channel Activity Terminal**: [http://localhost:5001](http://localhost:5001)

---

## 🔬 Automated Verification Flow

We have created an integration validation script inside `crm-backend/verify-flow.js` that verifies database creation, schemas, shopper query filters, and state webhook transitions.

To run the check:
```bash
cd crm-backend
node verify-flow.js
```

---

## ⚙️ System Design, Scaling & Tradeoffs

In a real production environment supporting millions of customer events, a standard monolithic SQLite database and synchronous loop would encounter bottlenecks. Here are the core scaling decisions and tradeoffs addressed for production preparation:

### 1. High-Throughput Message Gateways & Brokers
- **Bottleneck**: Processing dispatches sequentially over HTTP stalls thread performance when targeting millions of customers.
- **Scaling Strategy**: Instead of calling external APIs directly from the backend server thread, we push message payloads to a distributed queue like **RabbitMQ** or **Apache Kafka**. Decoupled worker microservices consume the queue, pacing dispatches relative to the gateway limits (rate-limiting thresholds).
- **Tradeoff**: Increases operational complexity (requires deploying and managing queue clusters) but ensures 100% decoupling and queue resilience.

### 2. DB Indexing & Read Replicas
- **Bottleneck**: Dynamic customer aggregation queries (`SUM(amount)`, time-based filters) trigger sequential table scans which slow down database response times.
- **Scaling Strategy**:
  - Store customer metadata in a relational store (e.g., PostgreSQL) with indexes on search parameters (`city`, `created_at`).
  - Create a composite index on orders: `CREATE INDEX idx_orders_customer_date ON orders(customer_id, purchase_date)`.
  - Move transactional order streams to a distributed column-oriented store (e.g. ClickHouse) or use read-replicas for analytical queries so write performance is unaffected.

### 3. Distributed Tracing & Callback Idempotency
- **Bottleneck**: Message status updates can arrive out-of-order or duplicate from webhook gateways, risking data pollution (e.g. registering "delivered" after "clicked").
- **Scaling Strategy**:
  - We use a state transition hierarchy (e.g., `sent` -> `delivered` -> `opened` -> `clicked`) matching status priority levels. Any incoming webhook callback checks if the current record has a higher priority state than the callback status. If yes, it discards the update.
  - Implement unique message keys (`messageId`) to deduplicate redundant network retries.

### 4. Hybrid AI Copilot Engine
- **Bottleneck**: Direct dependencies on live LLM APIs introduce latency (1-3s) and token cost overhead for deterministic database operations.
- **Scaling Strategy**:
  - We built a hybrid AI system: standard structured inputs (spend sliders, city selectors) map to direct queries, and NLP inputs pass to a fast LLM (`gemini-2.5-flash`) to infer query variables.
  - If LLM speed becomes a concern, the local regex parser provides fallback operation for standard marketing queries.
