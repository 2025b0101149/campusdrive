# CampusDrive Technical Architecture

## Overview

CampusDrive is a **shared-deployment, strictly isolated multi-tenant SaaS cloud file vault** built for ABES Engineering College clubs and departments (Problem Statement 3).

![CampusDrive Architecture Diagram](./architecture-diagram.svg)

## System Layers

```mermaid
flowchart LR
    U["ABES Club / Dept Users"] -->|HTTPS| FE["Render Static Site: React 19 + Vite + Tailwind"]
    FE -->|REST + JWT + X-Tenant-ID| API["Render Web Service: Node.js + Express API"]
    API -->|ACID SQL Pool| DB["Supabase PostgreSQL"]
    API -->|Private S3-compatible API| ST["Supabase Storage Bucket"]
    PUB["External Share Recipient"] -->|"GET /s/:token (10-min TTL)"| API
```

## Multi-Tenant Isolation Model

1. **Authentication Layer (`middleware/auth.js`)**: Verifies signed HS256 JWTs and resolves the authenticated `req.user` from PostgreSQL.
2. **Membership Verification (`middleware/tenant.js`)**: Never trusts a client-supplied `X-Tenant-ID` or `:id` route parameter on its own. Every tenant-scoped endpoint queries `tenant_members WHERE tenant_id = $1 AND user_id = $2` to verify active membership and load the authoritative `owner` or `member` role.
3. **Database Isolation (`sql/schema.sql`)**: Every file, file version, share link, invitation, and activity log carries a mandatory `tenant_id` foreign key with cascading cleanup. Queries filter by both resource `id` and verified `tenant_id`, preventing IDOR attacks.
4. **Object Storage Isolation (`config/supabase.js`)**: The Supabase Storage bucket (`campusdrive-files`) is kept **private**. Objects are stored under tenant-prefixed keys (`tenants/<tenant_id>/<uuid>-<filename>`) and streamed exclusively through the Express API using the server-side `SUPABASE_SERVICE_ROLE_KEY`.

## Database Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ TENANT_MEMBERS : joins
    TENANTS ||--o{ TENANT_MEMBERS : has
    TENANTS ||--o{ INVITATIONS : issues
    TENANTS ||--o{ FILES : owns
    FILES ||--o{ FILE_VERSIONS : retains_max_3
    FILES ||--o{ SHARE_LINKS : exposes_10m
    TENANTS ||--o{ ACTIVITY_LOGS : audits
    USERS ||--o{ ACTIVITY_LOGS : performs
```

## Quota, Versioning & Deduplication Flow

1. Incoming upload is held in memory (`Multer memoryStorage`) — **no files are written permanently to backend disk**.
2. `fileValidator.js` verifies file extension, MIME type, and **binary magic bytes** (`%PDF-`, PNG header, `FF D8 FF` JPEG, `PK\x03\x04` DOCX).
3. Inside a PostgreSQL transaction (`BEGIN ... COMMIT`), the tenant row is locked via `SELECT ... FOR UPDATE` to serialize concurrent uploads for the same tenant.
4. If the filename already exists in that tenant and already has 3 versions, the oldest version(s) beyond the latest 3 are marked for pruning in the same transaction.
5. Quota check computes projected usage against `15,728,640` bytes (15 MB). If exceeded, HTTP `413` is returned with exact `usedBytes`, `requestedBytes`, and `remainingBytes`.
6. When per-tenant SHA-256 deduplication is enabled, identical content hashes within that tenant reuse the existing tenant-scoped storage object and count once toward quota (without sharing blobs across tenants).
7. After `COMMIT`, pruned/unreferenced storage objects are deleted from Supabase Storage.
