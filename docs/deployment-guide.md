# CampusDrive Manual Cloud Setup & Deployment Guide

This guide covers all manual configuration steps required to deploy CampusDrive on **100% free-tier cloud services** (Render Static Site, Render Web Service, Supabase PostgreSQL, Supabase Storage, and GitHub).

---

## 1. Supabase Setup (PostgreSQL + Private Object Storage)

1. Sign in to [Supabase](https://supabase.com) (free tier, no credit card required) and create a project.
2. **Create the Private Storage Bucket**:
   - Navigate to **Storage** → **New bucket**.
   - Name: `campusdrive-files`
   - **Public bucket**: Keep **OFF (Private)** so direct public URLs are never exposed.
3. **Initialize the Database Schema**:
   - Open **SQL Editor** in Supabase, paste the full contents of `backend/sql/schema.sql`, and run it.
   - *(Note: The Express backend also runs idempotent schema initialization automatically on startup when `DATABASE_URL` connects cleanly.)*
4. **Collect Credentials**:
   - **Database URL**: Go to **Project Settings → Database → Connection string (URI)**. **IMPORTANT for Render Free Tier:** Select the **Transaction / Session Pooler URI** (`aws-0-<region>.pooler.supabase.com:6543/postgres` or `:5432`) because Render free instances use IPv4 outbound networking while direct `db.<ref>.supabase.co` hosts are IPv6-only on newer Supabase projects.
   - **Supabase URL & Service Role Key**: Go to **Project Settings → API** and copy `Project URL` and `service_role` secret key (server-side only).

---

## 2. Backend Deployment on Render Web Service

1. Push code to GitHub (`https://github.com/2025b0101149/campusdrive`).
2. In [Render](https://render.com), open your Web Service (`https://campusdrive-backend-9rfq.onrender.com`):
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
3. Verify Environment Variables on Render:
   - `NODE_ENV=production`
   - `PORT=10000`
   - `ROLL_NO=2500320100216`
   - `DATABASE_URL=<SUPABASE_POOLER_POSTGRES_URI>`
   - `JWT_SECRET=<STRONG_RANDOM_32+_CHAR_SECRET>`
   - `SUPABASE_URL=<YOUR_SUPABASE_PROJECT_URL>`
   - `SUPABASE_SERVICE_ROLE_KEY=<YOUR_SUPABASE_SERVICE_ROLE_KEY>`
   - `SUPABASE_STORAGE_BUCKET=campusdrive-files`
   - `FRONTEND_URL=https://<your-render-static-site>.onrender.com`
4. Click **Manual Deploy → Deploy latest commit** and verify:
   - `GET https://campusdrive-backend-9rfq.onrender.com/health` returns `{"status":"ok","roll_no":"2500320100216","problem":3,"commit":"<git-sha>"}`.
   - `GET https://campusdrive-backend-9rfq.onrender.com/api/diagnostics` returns `{"success":true,"data":{"dbConnected":true,"schemaReady":true,"storageConfigured":true,"jwtConfigured":true}}`.

---

## 3. Frontend Deployment on Render Static Site

1. In [Render](https://render.com) → **New +** → **Static Site** (or deploy via `render.yaml`):
   - **Repository**: `2025b0101149/campusdrive`
   - **Root Directory**: `frontend`
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
2. Add Environment Variable on the Static Site:
   - `VITE_API_URL=https://campusdrive-backend-9rfq.onrender.com`
3. Configure SPA Routing (**Redirects/Rewrites** tab on Render Static Site):
   - **Source**: `/*`
   - **Destination**: `/index.html`
   - **Action**: `Rewrite`
4. Copy the live Static Site URL (e.g., `https://campusdrive-frontend.onrender.com`) into `FRONTEND_URL` on the Render Backend Web Service so CORS permits API requests from your frontend.
