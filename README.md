# CampusDrive — Multi-Tenant SaaS File Vault

**ABES Engineering College Cloud Hackathon 2026 – Problem Statement 3**  
**Developer:** Anmol Teotia | **Roll Number:** `2500320100216` | **Course:** Fundamental Cloud Computing (`25VA302`)

---

## 1. Project Overview

**CampusDrive** is a production-quality, multi-tenant SaaS cloud file vault designed for **ABES Engineering College clubs and departments**. Multiple independent clubs and departments share a single cloud deployment while maintaining strictly isolated private workspaces.

Key capabilities include:
- **Isolated Multi-Tenant Workspaces**: Each club or department receives an isolated workspace with its own private files, storage quota, members, invite codes, share links, and audit trail.
- **Role-Based Access Control (RBAC)**: `Owner` (full workspace, invite, member, and deduplication settings management) and `Member` (file upload, preview, download, version restoration, and sharing).
- **Real Cloud Persistence**: Files are streamed through a stateless Node.js/Express API directly to private **Supabase Object Storage**, while metadata, versions, quotas, share tokens, and activity logs reside in **Supabase PostgreSQL**.
- **Version History & Auto-Pruning**: Re-uploading a filename automatically creates a new version, retains only the latest **3 versions**, prunes older versions from both PostgreSQL and Supabase Storage, and supports 1-click restoration.
- **10-Minute Expiring Share Links**: Cryptographically random 256-bit share tokens (`/s/:token`) allow controlled external downloads for exactly 10 minutes without ever exposing private Supabase Storage URLs.
- **Bonus Features**:
  - Per-tenant **SHA-256 Content Deduplication** (counts identical content once per tenant when enabled without breaking tenant isolation).
  - Interactive **Recharts Storage Usage Dashboard**.
  - In-browser **PDF & Image Previews**.
  - Zero-cost **AI Document Tagging & Summary** (optional free Hugging Face API support + built-in deterministic PDF/document analyzer fallback).

---

## 2. System Parameters

All mandatory parameters are enforced centrally in [`backend/src/config/systemConfig.js`](backend/src/config/systemConfig.js):

| Parameter | Enforced Value | Behavior |
|---|---|---|
| **Tenant Storage Quota** | **15 MB** (`15,728,640` bytes) | Rejects over-limit uploads (HTTP `413`) with exact `used`, `requested`, and `remaining` storage values |
| **Share-Link Expiration** | **10 minutes** (`600,000` ms) | Expired links return HTTP `410 Gone`; revoked links return HTTP `403 Forbidden` |
| **Maximum Versions per File** | **3 versions** | Older versions beyond the latest 3 are automatically deleted from PostgreSQL and Supabase Storage |
| **Allowed File Formats** | **PDF, PNG, JPG, DOCX** | Verified by extension, MIME type, and binary magic-byte inspection |

---

## 3. Technical Architecture

### Technology Stack
- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Axios, Recharts, Lucide React
- **Backend**: Node.js, Express.js, PostgreSQL (`pg`), JWT (`jsonwebtoken`), `bcryptjs`, Multer (`memoryStorage`), Helmet, Express Rate Limit
- **Cloud Services**: Render Static Site (Frontend), Render Web Service (Backend), Supabase PostgreSQL (Database), Supabase Storage (Private Object Storage), GitHub (Version Control)

### Architecture Diagram
![CampusDrive Architecture Diagram](docs/architecture-diagram.png)

Additional diagram formats:
- Vector SVG: [docs/architecture-diagram.svg](docs/architecture-diagram.svg)
- Printable PDF: [docs/architecture-diagram.pdf](docs/architecture-diagram.pdf)
- Detailed Mermaid & ER diagrams: [docs/architecture.md](docs/architecture.md)

### Database Schema (`backend/sql/schema.sql`)
Normalized PostgreSQL tables with primary keys, foreign keys, unique constraints, indexes, and cascading deletes:
- `users`
- `tenants`
- `tenant_members`
- `invitations`
- `files`
- `file_versions`
- `share_links`
- `activity_logs`

All quota checks, version pruning, and restorations execute inside ACID PostgreSQL transactions using `SELECT ... FOR UPDATE` row locking on the tenant record to prevent race conditions.

---

## 4. Proof of Zero Cost

CampusDrive is engineered exclusively on free-tier cloud plans requiring **no credit card or paid upgrades**:

| Layer | Provider | Plan Used | Free-Tier Limits |
|---|---|---|---|
| **Frontend Hosting** | Render Static Site | Free Tier | Automatic HTTPS, global CDN & SPA rewrite (`/* -> /index.html`) |
| **Backend API** | Render Web Service | Free Tier | 750 free instance hours/month, Node.js runtime, `/health` probe |
| **Relational Database** | Supabase | Free Tier | 500 MB PostgreSQL database, SSL pooler |
| **Object Storage** | Supabase Storage | Free Tier | 1 GB private storage bucket, 2 GB egress |
| **Source Control** | GitHub | Free | Public/private repositories & Git commit SHA tracking |
| **AI Tagging (Bonus)** | Built-in + Optional HF Free API | Free (Card-Free) | Local PDF keyword/text extractor + optional free Hugging Face token |

---

## 5. Scaling to 800 Users

To scale CampusDrive cleanly to **800 concurrent/registered ABES campus users** (e.g., ~40 clubs/departments × 20 members):
1. **Database Connection Pooling**: Use Supabase's PgBouncer Transaction Pooler (`port 6543`) to multiplex hundreds of concurrent Express requests across limited PostgreSQL connections, backed by composite indexes on `(tenant_id, updated_at)`, `(tenant_id, sha256_hash)`, and `(token)`.
2. **Stateless API Horizontal Scaling**: The Express backend stores **zero local disk files** (`Multer memoryStorage`) and **zero in-memory sessions** (stateless JWTs), allowing horizontal scaling across multiple Render/container instances behind a load balancer.
3. **Storage & Bandwidth Efficiency**:
   - **SHA-256 Deduplication** prevents duplicate uploads of shared handouts/syllabi inside a workspace from consuming extra object storage.
   - **3-Version Retention Cap** bounds per-file storage growth automatically.
   - **800-User Capacity Estimate**: 40 tenants × 15 MB max quota = 600 MB total object storage ceiling, staying well within free/low-cost storage tiers, while database metadata rows (~10–20 MB) fit comfortably in PostgreSQL memory buffers.
4. **Streaming & Rate Limiting**: Per-IP rate limiters (`authLimiter`, `shareLimiter`, `generalLimiter`) protect against abuse, and migrating from buffered downloads to proxied streams further reduces backend RAM under heavy concurrent downloads.

---

## 6. Setup and API

### Local Installation

1. **Clone & install dependencies**:
   ```bash
   git clone https://github.com/2025b0101149/campusdrive.git
   cd campusdrive
   cd backend && npm install
   cd ../frontend && npm install
   ```
2. **Configure environment variables**:
   - Copy `backend/.env.example` to `backend/.env` and fill in your Supabase `DATABASE_URL` (use the Supabase Pooler URI for IPv4 compatibility), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, and `ROLL_NO=2500320100216`.
   - Copy `frontend/.env.example` to `frontend/.env` (`VITE_API_URL=http://localhost:5000` for local dev, or `https://campusdrive-backend-9rfq.onrender.com` for production).
3. **Initialize PostgreSQL schema & Storage**:
   - Create a **private** Supabase Storage bucket named `campusdrive-files`.
   - Run `backend/sql/schema.sql` in the Supabase SQL Editor (the backend also auto-verifies/initializes idempotent schema tables on startup).
4. **Start development servers**:
   ```bash
   # Terminal 1 (Backend on http://localhost:5000)
   cd backend && npm run dev

   # Terminal 2 (Frontend on http://localhost:5173)
   cd frontend && npm run dev
   ```

### Testing Instructions

Run the automated backend unit, security, quota, versioning, deduplication, and tenant isolation suite:
```bash
cd backend
npm test
```
Verify connectivity against live Supabase PostgreSQL + Supabase Storage (with `backend/.env` configured):
```bash
cd backend
node tests/liveSupabaseVerification.js
```
Build and verify the production frontend bundle:
```bash
cd frontend
npm run build
```

### API Documentation

All tenant-scoped API endpoints require `Authorization: Bearer <token>` and `X-Tenant-ID: <tenant_uuid>` (unless `:id` is in the URL path).

#### Mandatory Endpoints
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{"status":"ok","roll_no":"2500320100216","problem":3,"commit":"<git-sha>"}` |
| `POST` | `/api/files` | JWT + Member | Upload file (`multipart/form-data`, field `file`), enforces format, 15 MB quota & 3-version limit |
| `GET` | `/api/files` | JWT + Member | List tenant files (`?search=&type=&sortBy=date\|name\|size&sortOrder=asc\|desc`) |
| `POST` | `/api/files/:id/share` | JWT + Member | Create 10-minute expiring share link (`/s/:token`) |
| `GET` | `/s/:token` | Public | Download shared file; returns `410` if expired or `403` if revoked |
| `GET` | `/api/tenants/:id/usage` | JWT + Member | Returns tenant quota, used/remaining bytes, percentage, dedup savings & format breakdown |

#### Additional Endpoints
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Tenants & Team**: `GET /api/tenants`, `POST /api/tenants`, `POST /api/tenants/join`, `PATCH /api/tenants/:id/settings`, `GET /api/tenants/:id/members`, `PATCH /api/tenants/:id/members/:userId`, `DELETE /api/tenants/:id/members/:userId`, `POST /api/tenants/:id/invitations`, `GET /api/tenants/:id/invitations`, `DELETE /api/tenants/:id/invitations/:inviteId`
- **Files & Versions**: `GET /api/files/:id`, `GET /api/files/:id/download`, `GET /api/files/:id/versions`, `POST /api/files/:id/versions/:versionId/restore`, `DELETE /api/files/:id`
- **Shares, Activity & Dashboard**: `GET /api/shares`, `DELETE /api/shares/:shareId`, `GET /api/shares/public/:token`, `GET /api/activity`, `GET /api/dashboard/stats`, `GET /api/config`

### Deployment Instructions
See [docs/deployment-guide.md](docs/deployment-guide.md) for complete step-by-step instructions for Supabase, Render Web Service, and Render Static Site ([render.yaml](render.yaml)).

---

## 7. Important Links

- **GitHub Repository**: https://github.com/2025b0101149/campusdrive
- **Frontend Live URL (Render Static Site)**: https://campusdrive-cser.onrender.com
- **Backend Live URL (Render Web Service)**: https://campusdrive-backend-9rfq.onrender.com
- **Backend Health Endpoint**: https://campusdrive-backend-9rfq.onrender.com/health
- **Architecture Document**: [docs/architecture.md](docs/architecture.md)
- **Architecture Diagram (PNG / PDF)**: [docs/architecture-diagram.png](docs/architecture-diagram.png) | [docs/architecture-diagram.pdf](docs/architecture-diagram.pdf)
- **2–3 Minute Demo Script**: [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md)
- **Hackathon Submission Summary**: [docs/HACKATHON-SUBMISSION.md](docs/HACKATHON-SUBMISSION.md)
- **Deployment Guide**: [docs/deployment-guide.md](docs/deployment-guide.md)

---

## 8. Declaration

I, **Anmol Teotia** (Roll Number: `2500320100216`), declare that **CampusDrive** has been designed and implemented individually as part of **Fundamental Cloud Computing (25VA302)** for the **ABES Engineering College Cloud Hackathon 2026 – Problem Statement 3**, strictly utilizing zero-cost cloud services and enforcing multi-tenant isolation, 15 MB storage quotas, 3-version retention, and 10-minute expiring share links.
