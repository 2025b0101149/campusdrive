# ABES Engineering College Cloud Hackathon 2026 — Final Submission

## Candidate & Project Details

| Field | Value |
|---|---|
| **Student Name** | Anmol Teotia |
| **Roll Number** | `2500320100216` |
| **Course** | Fundamental Cloud Computing (`25VA302`) |
| **Problem Statement** | Problem Statement 3 — Multi-Tenant SaaS File Vault (`CampusDrive`) |
| **GitHub Repository** | https://github.com/2025b0101149/campusdrive |
| **Frontend Live URL (Render Static Site)** | https://campusdrive-cser.onrender.com |
| **Backend Live URL (Render Web Service)** | https://campusdrive-backend-9rfq.onrender.com |
| **Health Endpoint** | https://campusdrive-backend-9rfq.onrender.com/health |
| **Database** | Supabase PostgreSQL |
| **Object Storage** | Supabase Storage (Private Bucket: `campusdrive-files`) |
| **Frontend Hosting** | Render Static Site |

---

## Mandatory System Configuration Verification

All mandatory constraints are defined in one central configuration file: [`backend/src/config/systemConfig.js`](../backend/src/config/systemConfig.js).

| Requirement | Configured Value | Enforcement Mechanism |
|---|---|---|
| **Tenant Storage Quota** | `15 MB` (`15,728,640` bytes) | PostgreSQL transaction with `SELECT ... FOR UPDATE` row lock; returns HTTP `413` with exact `usedBytes`, `requestedBytes`, `remainingBytes` |
| **Share-Link Expiration** | `10 minutes` (`600,000` ms) | Stored in `share_links.expires_at`; backend rejects expired tokens with HTTP `410 Gone` and revoked tokens with HTTP `403` |
| **Maximum Versions Retained** | `3` | Automatically prunes oldest version rows and unreferenced Supabase Storage objects when version count exceeds 3 |
| **Allowed File Formats** | `PDF`, `PNG`, `JPG`, `DOCX` | Validated by extension, MIME type, and binary magic-byte inspection (`fileValidator.js`) |
| **Health Endpoint** | `GET /health` | Returns `{"status":"ok","roll_no":"2500320100216","problem":3,"commit":"<git-sha>"}` |

---

## Verification Matrix

| Feature Area | Verified Behavior | Automated Test / Live Check |
|---|---|---|
| **Auth & Tenant Onboarding** | Registration, bcrypt password hashing, JWT login, logout, workspace creation (`owner` role) | `authService.js`, `authRoutes.js` |
| **Invitations & RBAC** | Unique `ABES-XXXX-XXXX` invite codes, member joining (`member` role), owner-only invite/settings controls | `tenantService.js`, `tenantRoutes.js` |
| **Strict Tenant Isolation** | Every query scoped by verified `tenant_members` check; cross-tenant file/usage/activity requests return `403`/`404` | `apiAndSecurity.test.js` |
| **Cloud Storage & Versioning** | Memory-buffered Multer upload -> private Supabase Storage; 4th upload prunes v1; restore creates new active version | `fileService.js`, `apiAndSecurity.test.js` |
| **15 MB Quota & Deletion** | Counts all retained versions; rejects over-quota uploads with `used`, `requested`, `remaining`; delete frees quota | `apiAndSecurity.test.js` |
| **Expiring Share Links** | 256-bit CSPRNG `/s/:token` streams file without exposing Supabase URLs; returns `410` after 10 minutes | `shareService.js`, `apiAndSecurity.test.js` |
| **Activity Logs** | Logs `UPLOAD`, `VERSION_UPLOAD`, `DOWNLOAD`, `SHARE_CREATE`, `SHARE_DOWNLOAD`, `RESTORE`, `DELETE`, `INVITE_CREATE`, `MEMBER_JOIN` | `activityService.js`, `apiAndSecurity.test.js` |
| **Bonus Features** | Per-tenant SHA-256 deduplication, Recharts storage analytics, PDF/image inline previews, zero-cost AI document tags/summaries | `deduplication.test.js`, `aiService.js` |

---

## Deliverables Checklist

- [x] Source code (`backend/` + `frontend/`) pushed to GitHub (`https://github.com/2025b0101149/campusdrive`)
- [x] Live Render backend & `/health` endpoint verified (`roll_no: 2500320100216`, `problem: 3`, real Git commit hash)
- [x] Architecture diagrams: [architecture-diagram.svg](./architecture-diagram.svg), [architecture-diagram.png](./architecture-diagram.png), [architecture-diagram.pdf](./architecture-diagram.pdf)
- [x] Architecture & Database docs: [architecture.md](./architecture.md) & [schema.sql](../backend/sql/schema.sql)
- [x] 2–3 Minute Demo Script: [DEMO-SCRIPT.md](./DEMO-SCRIPT.md)
- [x] Deployment Guide: [deployment-guide.md](./deployment-guide.md)
- [x] Complete [README.md](../README.md)
