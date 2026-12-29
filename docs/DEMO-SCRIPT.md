# CampusDrive — 2 to 3 Minute Hackathon Demo Script

**Presenter:** Anmol Teotia  
**Roll Number:** 2500320100216  
**Problem Statement:** 3 — Multi-Tenant SaaS File Vault for ABES Clubs & Departments  
**Course:** Fundamental Cloud Computing (25VA302)  
**Target Duration:** ~2 minutes 45 seconds

---

## 0:00 – 0:25 | Introduction & Health Probe

**Action:** Show the live backend health endpoint in a browser or terminal, then open the CampusDrive Landing Page.

```bash
curl https://campusdrive-backend-9rfq.onrender.com/health
```

**Talking Points:**
- *"Hello everyone, I'm Anmol Teotia (Roll No. 2500320100216), presenting **CampusDrive** for Problem Statement 3."*
- *"CampusDrive is a real, multi-tenant SaaS cloud file vault for ABES clubs and departments running on a 100% zero-cost cloud stack: Vercel for the React frontend, Render for the stateless Express REST API, Supabase PostgreSQL for ACID metadata, and private Supabase Object Storage for file blobs."*
- *"Here on `/health`, the live Render server confirms `status: ok`, `roll_no: 2500320100216`, `problem: 3`, and the real Git commit hash."*

---

## 0:25 – 1:05 | Multi-Tenancy, RBAC & Invite Codes

**Action:** Register/Sign in as **Owner** of Workspace A (e.g., *ABES Cloud Club*), open **Team Members**, and generate an invite code (`ABES-XXXX-XXXX`). Switch to a second browser/incognito window, register a second user using that invite code, and show they join as a **Member**.

**Talking Points:**
- *"Each club or department receives an isolated 15 MB private workspace. Creating a workspace assigns the creator as `Owner`, while members join via cryptographically random invite codes with the `Member` role."*
- *"Every tenant-scoped request is verified in PostgreSQL via `tenant_members`—the backend never trusts a client-supplied tenant ID without verifying membership, preventing IDOR and cross-tenant data leaks."*

---

## 1:05 – 1:50 | Cloud Upload, Format Validation, 15 MB Quota & 3-Version Pruning

**Action:**
1. Attempt to upload an unsupported `.txt` file → show instant rejection (`PDF, PNG, JPG, DOCX` only).
2. Upload `project-report.pdf` four times → open **Version History** and show only the latest **3 versions** (`v4, v3, v2`) are retained while `v1` was automatically pruned from both PostgreSQL and Supabase Storage.
3. Click **Restore** on `v2` → show `v5` created as the current active version.
4. Show **Storage Usage** charts and explain how uploading >15 MB returns HTTP `413` with exact `used`, `requested`, and `remaining` bytes.

**Talking Points:**
- *"Uploads are streamed through `multer.memoryStorage()` and validated by extension, MIME type, and binary magic bytes—zero files are saved permanently on the backend disk."*
- *"Inside a PostgreSQL `FOR UPDATE` transaction, CampusDrive enforces the 15 MB quota across all retained versions and automatically prunes versions beyond 3."*

---

## 1:50 – 2:30 | 10-Minute Expiring Share Links & Activity Audit Logs

**Action:**
1. On **My Files**, click **Share** on `project-report.pdf` → show the 256-bit `/s/:token` link and live 10-minute countdown.
2. Open the share link in an incognito tab → show the file downloads without exposing any private Supabase Storage URL.
3. Open **Activity Logs** → show `UPLOAD`, `VERSION_UPLOAD`, `RESTORE`, `SHARE_CREATE`, and `SHARE_DOWNLOAD` entries scoped strictly to this tenant.
4. Delete the file → return to **Dashboard** / **Storage Usage** and show occupied quota immediately released back to `0 B`.

**Talking Points:**
- *"Share links use a 256-bit random token expiring after exactly 10 minutes, returning HTTP 410 Gone once expired, and private Supabase bucket URLs are never exposed."*

---

## 2:30 – 2:45 | Bonus Features & Closing

**Action:** Briefly open **File Preview** (PDF/Image inline preview + AI tags) and **Settings** (SHA-256 Content Deduplication toggle).

**Talking Points:**
- *"Beyond the mandatory features, CampusDrive includes inline PDF/image previews, Recharts storage analytics, zero-cost AI document tagging, and per-tenant SHA-256 deduplication. Thank you!"*
