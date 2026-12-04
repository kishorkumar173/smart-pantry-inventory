# Smart Grocery List & Inventory Manager

A full-stack, offline-capable **Progressive Web App (PWA)** for shared household, hostel mess, and small café pantry inventory tracking, expiry monitoring, recipe-driven grocery lists, price history analytics, receipt OCR parsing, and barcode scanning.

## Architecture

- **`apps/web`** — Next.js (App Router, React, TypeScript, Tailwind CSS) responsive PWA with Service Worker, IndexedDB offline cache & sync queue, camera/manual barcode scanner, receipt OCR uploader, store-aisle grouped grocery list, pantry expiry heatmap, recipes manager, and price history analytics.
- **`apps/api`** — NestJS + Prisma REST API with JWT authentication (`bcrypt` + `@nestjs/jwt`), Helmet, rate limiting, multi-tenant household authorization, low-stock/expiry/recipe suggestion engine, price tracking, and BullMQ/Redis daily digest jobs (with graceful in-process fallback when Redis is absent).
- **`apps/ingest`** — FastAPI microservice for receipt line-item OCR/NER parsing (`POST /ocr/receipt`, `POST /ocr/parse-text`) and barcode catalog + OpenFoodFacts lookup (`GET /barcode/{code}`).
- **`infra`** — Docker Compose stack (PostgreSQL 16, Redis 7, API, Ingest, Web), environment templates, and database seed helpers.

## Quick Start (Local Executable Mode — Zero External DB Required)

1. **Setup & Seed** (creates Python venv for FastAPI, installs Node deps, pushes local SQLite dev schema, and seeds demo data):
   ```powershell
   .\setup-local.ps1
   ```
2. **Start all 3 services** (`web` on `:3000`, `api` on `:3001`, `ingest` on `:8000`):
   ```powershell
   .\start-local.ps1
   ```
3. Open **http://localhost:3000** and sign in with the demo account (one-click **Demo Login** button or `aarav@pantry.local` / `Password123!`).

## Docker Compose Mode (PostgreSQL 16 + Redis 7 + BullMQ)

```bash
docker compose -f infra/docker-compose.yml up --build
```
