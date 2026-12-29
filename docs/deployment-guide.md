# CampusDrive Manual Cloud Setup & Deployment Guide

This guide covers all manual configuration steps required to deploy CampusDrive on **100% free-tier cloud services** (Supabase, Render, and Vercel).

---

## 1. Supabase Setup (PostgreSQL + Private Object Storage)

1. Sign in to [Supabase](https://supabase.com) (free tier, no credit card required) and create a new project (e.g., `campusdrive-prod`).
2. **Create the Private Storage Bucket**:
   - Navigate to **Storage** → **New bucket**.
   - Name: `campusdrive-files`
   - **Public bucket**: Keep **OFF (Private)** so direct public URLs are never exposed.
3. **Initialize the Database Schema**:
   - Open **SQL Editor** in Supabase.
   - Copy the full contents of `backend/sql/schema.sql` and run it.
   - Alternatively, from your local machine after setting `backend/.env`, run:
     ```bash
     cd backend
     npm run db:init
     ```
4. **Collect Credentials**:
   - **Database URL**: Go to **Project Settings → Database → Connection string (URI)** (Transaction/Session Pooler URI works cleanly with IPv4 on Render).
   - **Supabase URL & Service Role Key**: Go to **Project Settings → API** and copy `Project URL` and `service_role` secret key (keep server-side only!).

---

## 2. Backend Deployment on Render (Free Web Service)

1. Push your repository to GitHub (verify `.env` files are ignored and never committed).
2. Sign in to [Render](https://render.com) → **New +** → **Web Service** (or use `render.yaml` Blueprint).
3. Configure:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
   - **Health Check Path**: `/health`
4. Add Environment Variables on Render:
   - `NODE_ENV=production`
   - `PORT=10000`
   - `ROLL_NO=<YOUR_ACTUAL_ABES_ROLL_NUMBER>`
   - `DATABASE_URL=<YOUR_SUPABASE_POSTGRES_URI>`
   - `JWT_SECRET=<STRONG_RANDOM_32+_CHAR_SECRET>`
   - `SUPABASE_URL=<YOUR_SUPABASE_PROJECT_URL>`
   - `SUPABASE_SERVICE_ROLE_KEY=<YOUR_SUPABASE_SERVICE_ROLE_KEY>`
   - `SUPABASE_STORAGE_BUCKET=campusdrive-files`
   - `FRONTEND_URL=https://<your-vercel-domain>.vercel.app`
5. Deploy and verify `https://<your-render-service>.onrender.com/health` returns HTTP `200` with `"status": "ok"`, `"problem": 3`, your `"roll_no"`, and the real `"commit"` hash.

---

## 3. Frontend Deployment on Vercel (Free Hobby Plan)

1. Sign in to [Vercel](https://vercel.com) → **Add New Project** → Import your GitHub repository.
2. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variable on Vercel:
   - `VITE_API_URL=https://<your-render-service>.onrender.com`
4. Deploy. `frontend/vercel.json` automatically configures SPA rewrites for React Router routes (`/dashboard`, `/files`, `/share/:token`, etc.).
5. Update `FRONTEND_URL` on Render if your final Vercel URL changed so CORS allows requests from your deployed frontend.
