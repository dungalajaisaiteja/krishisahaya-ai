# KrishiSahaya AI — Agriculture Crop Advisory Assistant

A production-grade, end-to-end **AI-Powered Agriculture Crop Advisory Assistant** built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Drizzle ORM + PostgreSQL (`pgvector`)**, optional **Redis** TTL caching, **hybrid RAG**, and **deterministic post-LLM agronomic safety guardrails**.

---

## Key Features

1. **Localized Mobile-First Intake Form (`src/components/AdvisoryForm.tsx`)**
   - Region/State/District cascading selectors (defaulting to **Andhra Pradesh / Visakhapatnam / Sontyam**).
   - Browser GPS button + **zero-tile offline SVG pin-drop map** (`src/components/PinDropMap.tsx`) for low-bandwidth rural networks.
   - Soil type, optional soil pH, irrigation source, season (Kharif/Rabi/Zaid), crop stage, rotation history, symptom chips, and days-to-harvest.
   - Client-side **Canvas image compression** + heuristic blur/brightness quality estimator (`src/lib/image-compress.ts`).
   - **5-language i18n JSON bundles** (`en`, `te`, `hi`, `ta`, `mr`), tone switch (Concise Field Guide vs. Detailed Agronomic Rationale), unit toggle (Acres ↔ Hectares), and offline cache toggle.
   - Zod client/server validation, autosave drafts to **`localStorage` + IndexedDB**, and URL-shareable snapshots (`?snapshot=...`).

2. **5-Stage AI Advisory & Safety Pipeline (`src/lib/ai/`)**
   - **Ingest & Normalize**: Concurrent weather/ET0 (`open-meteo` live + climatology fallback), soil health/NDVI, and mandi commodity price adapters with TTL cache.
   - **Hybrid RAG Retrieval** (`rag.ts`): Native **`pgvector` cosine distance** when PostgreSQL + `pgvector` is active, with local cosine + lexical crop/region/language boosting fallback over curated ANGRAU/ICAR/CICR/IIMR/CIBRC guidelines.
   - **Multimodal Synthesis** (`provider.ts`): Supports **Google Gemini** (`GEMINI_API_KEY`), **OpenAI** (`OPENAI_API_KEY`), and a zero-key deterministic RAG-grounded agronomic synthesizer.
   - **Deterministic Guardrails** (`guardrails.ts`): Runs *after* synthesis to block/strip banned or crop-restricted chemicals (e.g., Endosulfan, Phorate, Monocrotophos on chilli/vegetables), redact extreme dosages, flag soil pH incompatibilities (lime on alkaline vertisol / gypsum on acidic laterite), enforce Pre-Harvest Intervals (PHI), and lower confidence / escalate blurry photos or severe pathogens.
   - **Observability & Audit**: Records model/prompt version, latency, token usage, retrieval hits, and every guardrail intervention.

3. **Domain Schema & Persistence (`src/db/`)**
   - Full **Drizzle ORM + PostgreSQL (`pgvector`)** schema and migration (`src/db/migrations/0001_initial.sql`):
     `farmer_profiles`, `farm_plots`, `advisory_sessions`, `advisory_recommendations`, `field_feedback`, `agronomy_documents`, `advisory_audit_logs`.
   - Automatic atomic local JSON fallback (`.data/krishisahaya-store.json`) when `DATABASE_URL` is unset or offline, so demos and tests work immediately without Docker.

4. **Security, Accessibility & PWA**
   - Rate limiting, idempotency keys (`Idempotency-Key`), strict CORS, CSP & security headers, MIME allowlist + magic-byte signature verification on uploads, path-traversal guards, PII masking, and structured error envelopes.
   - WCAG AA contrast, `>= 44px` touch targets, keyboard navigation, Telugu/Devanagari/Tamil font stacks, clean `@media print` agronomist summary view, and Service Worker caching (`public/sw.js` + `/offline`).

---

## Quick Start (Local Development)

> **Prerequisites:** Node.js `>= 20.0.0`, npm (and optional Docker Desktop for PostgreSQL + pgvector + Redis).

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# (Leave API keys blank to run zero-key mode with deterministic RAG + Open-Meteo live weather)

# 3. Seed sample plots & agronomy RAG documents (PostgreSQL or local fallback)
npm run db:seed

# 4. Run development server
npm run dev
```

Open http://localhost:3000.

---

## Docker Compose (PostgreSQL + pgvector + Redis + App)

```bash
docker compose up --build -d
docker compose exec app npx tsx src/db/seed.ts
```

Database schema (`src/db/migrations/0001_initial.sql`) runs automatically on first Postgres initialization.

---

## API Endpoints

OpenAPI 3.1 spec is served at **`GET /api/openapi`**.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/advisories` | Validate input, enforce idempotency & rate limit, execute 5-stage pipeline |
| `GET` | `/api/advisories` | List recent advisory sessions |
| `GET` | `/api/advisories/:id` | Fetch full advisory, weather/soil/market snapshots, citations, guardrails, feedback |
| `POST` | `/api/advisories/:id/feedback` | Save outcome (`applied`/`partial`/`skipped`/`issue`), 1–5 rating, notes, checked tasks |
| `GET` / `POST` | `/api/plots` | List and create saved farm plots |
| `GET` / `PATCH` / `DELETE` | `/api/plots/:id` | Read, update, or delete a farm plot |
| `POST` | `/api/uploads/presign` | Validate MIME/magic bytes/size and store crop photo (multipart, base64, or S3 descriptor) |
| `GET` | `/api/uploads/:filename` | Serve validated uploaded crop imagery |
| `GET` | `/api/health` | Readiness probe for DB, `pgvector`/RAG corpus, cache, LLM provider, and adapters |

---

## Verification, Tests & Evaluation Harness

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm test            # vitest run (schemas, guardrails, RAG pipeline, API integration)
npm run eval        # Golden-set eval harness (eval/golden-set.json)
npm run build       # next build (production standalone bundle)
```

---

## Optional External API Keys for Live Production Traffic

The app runs completely out of the box with zero API keys (using Open-Meteo live weather, regional fallbacks, and the deterministic RAG-grounded agronomic engine). For full live production traffic, configure in `.env`:

- `DATABASE_URL` — PostgreSQL 16+ with `pgvector` extension
- `REDIS_URL` — Redis 7+ for distributed weather/mandi TTL caching
- `GEMINI_API_KEY` or `OPENAI_API_KEY` — Live multimodal LLM synthesis & embeddings
- `MANDI_API_KEY` — India Data.gov.in / Agmarknet commodity prices
- `SOIL_NDVI_API_URL` / `SOIL_NDVI_API_KEY` — Live Soil Health Card / satellite NDVI feed
- `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` — Production object storage for crop photos

---

## Agronomic Disclaimer

KrishiSahaya AI provides agronomic **decision-support guidance** only. It is not a substitute for certified local extension officers (KVK, ANGRAU, Mandal Agricultural Officer) or accredited laboratory diagnostics. Always verify CIBRC label approvals, dosages, pre-harvest intervals (PHI), and PPE requirements before applying any crop protection product.
