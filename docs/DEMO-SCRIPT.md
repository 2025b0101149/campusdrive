# CampusDrive — Complete 2–3 Minute Hackathon Demo Script & Recording Guide

**Student Name:** Anmol Teotia  
**Roll Number:** `2500320100216`  
**Problem Statement:** 3 — Multi-Tenant SaaS File Vault for ABES Clubs & Departments  
**Course:** Fundamental Cloud Computing (`25VA302`)  
**Frontend Live URL:** `https://campusdrive-cser.onrender.com`  
**Backend Live URL:** `https://campusdrive-backend-9rfq.onrender.com`  
**Health URL:** `https://campusdrive-backend-9rfq.onrender.com/health`  
**Target Recording Duration:** `2 minutes 40 seconds`

---

## Pre-Recording Checklist & Evaluator Test Account

Before pressing **Start Recording** in OBS Studio, prepare:
1. **Live Services Verified**:
   - Backend `/health` returns `{"status":"ok","roll_no":"2500320100216","problem":3,"commit":"<git-sha>"}`.
   - Frontend Render Static Site is open in Chrome/Edge at `100%` zoom (`1920x1080` maximized window, bookmarks bar hidden with `Ctrl+Shift+B`).
2. **Sample Test Files Ready on Desktop (`DemoFiles/` folder)**:
   - `abes-notes.pdf` (~500 KB valid PDF) — upload 4 times (or 4 slight variants with same filename `abes-notes.pdf`) to demonstrate version retention (`v4, v3, v2` kept; `v1` auto-deleted).
   - `notes.txt` (~1 KB plain text) — to demonstrate instant unsupported format rejection.
   - `oversize-test.pdf` (~16 MB valid PDF header) — to demonstrate exact `15 MB` quota enforcement (`used`, `requested`, `remaining`).
3. **Separate Evaluator Test Account (Never Use Personal Credentials)**:
   - Register a dedicated demo/evaluator account inside the app (e.g., `evaluator.abes@example.com` / `Evaluator@2026!`, Workspace: `ABES Cloud Club Demo`) — never expose your personal email, Supabase password, or Render tokens on screen.
   - Optionally keep a second incognito window ready with a second workspace (`ABES Robotics Demo`, user `member.demo@example.com`) to show invite-code joining and tenant isolation.

---

## Scene-by-Scene Demo Script (0:00 – 2:40)

### Scene 1 — `0:00 – 0:20` | Project Introduction & Live Health Endpoint

**Exact Browser Actions:**
1. Start on Tab 1 showing `https://campusdrive-backend-9rfq.onrender.com/health` JSON response (`status: ok`, `roll_no: 2500320100216`, `problem: 3`, `commit`).
2. Switch to Tab 2 showing the **CampusDrive Landing Page** on Render Static Site.
3. Briefly scroll to highlight the `15 MB Quota`, `10 Minutes Share TTL`, `Latest 3 Versions`, and `PDF, PNG, JPG, DOCX` parameter cards.

**Narration to Speak:**
> "Hello, I am Anmol Teotia, Roll Number 2500320100216, presenting **CampusDrive** for Problem Statement 3 of the ABES Cloud Hackathon 2026. CampusDrive is a multi-tenant SaaS file vault built for ABES clubs and departments on a zero-cost cloud stack: React on Render Static Site, Express API on Render Web Service, Supabase PostgreSQL, and private Supabase Storage. Here, our live `/health` endpoint confirms status OK, roll number `2500320100216`, problem 3, and the real Git commit hash."

---

### Scene 2 — `0:20 – 0:45` | Login, Tenant Management & Owner/Member Roles

**Exact Browser Actions:**
1. Click **Sign In** and log in using the dedicated evaluator test account (`evaluator.abes@example.com`).
2. On **Workspace Overview (`/dashboard`)**, point to the **Active Workspace** dropdown in the sidebar showing the workspace name and `owner` badge.
3. Navigate to **Team Members (`/members`)**, click **Generate Invite Code**, and show the `ABES-XXXX-XXXX` invite code and the Owner/Member role table.
4. *(Quick switch or highlight)* Show the second workspace/member role (`member` badge) to demonstrate multi-tenant RBAC isolation.

**Narration to Speak:**
> "After logging in with JWT authentication and bcrypt password hashing, each club operates inside an isolated private workspace. As the workspace Owner, I can view team members, manage roles, and generate unique invite codes like `ABES-XXXX-XXXX` for club members to join with the Member role. Every backend API verifies membership in PostgreSQL `tenant_members`—never trusting a client-supplied tenant ID—preventing IDOR and cross-tenant access."

---

### Scene 3 — `0:45 – 1:15` | File Upload, Format Validation & Download

**Exact Browser Actions:**
1. Navigate to **My Files (`/files`)** and click **Upload File**.
2. First attempt to select `notes.txt` → show the immediate client/server rejection message (`Allowed formats: PDF, PNG, JPG, DOCX`).
3. Upload `abes-notes.pdf` → show the upload progress bar and success toast (`Uploaded "abes-notes.pdf"`).
4. Click the **Preview** (eye) icon to open `/files/:id/preview` (showing inline PDF preview + auto-generated tags), then click **Download** to show the file downloading directly from private Supabase Storage via the API.

**Narration to Speak:**
> "Now let's test file management. Uploading an unsupported `.txt` file is immediately rejected because only PDF, PNG, JPG, and DOCX formats are allowed, verified with binary magic-byte checks. Uploading `abes-notes.pdf` streams the file through Multer memory storage straight into private Supabase Object Storage—nothing is stored permanently on the backend disk. We can preview the PDF directly in the browser and download it securely through the backend."

---

### Scene 4 — `1:15 – 1:35` | 15 MB Tenant Storage Quota

**Exact Browser Actions:**
1. Click **Storage Usage (`/storage`)** in the sidebar to show the real-time `15 MB` quota bar, used bytes, remaining bytes, and Recharts format breakdown chart.
2. Click **Upload File** in the sidebar and attempt to upload `oversize-test.pdf` (`16 MB`).
3. Show the HTTP `413` quota error banner displaying exact **Used**, **Requested**, and **Remaining** storage values. Close the modal.

**Narration to Speak:**
> "Each tenant is strictly capped at a 15 MB storage quota. On the Storage Usage dashboard, we see real-time byte accounting and format charts. When I attempt to upload a 16 MB PDF that exceeds the 15 MB limit, the backend transaction rejects it with HTTP 413 and returns the exact used, requested, and remaining storage values."

---

### Scene 5 — `1:35 – 1:55` | File Versioning (Latest 3 Versions Retained) & Restore

**Exact Browser Actions:**
1. Go back to **My Files (`/files`)**, click **Upload File**, and upload `abes-notes.pdf` three more times (`v2`, `v3`, `v4`).
2. Click the version badge (`v4 (3/3)`) to open **File Version History (`/files/:id/versions`)**.
3. Point out that only versions `v4`, `v3`, and `v2` are retained (`v1` was automatically pruned from PostgreSQL and Supabase Storage).
4. Click **Restore** on `v2` and confirm → show `v5` created as the new Current Active version (`Restored from v2`).

**Narration to Speak:**
> "Uploading the same filename automatically creates new file versions. After four uploads of `abes-notes.pdf`, CampusDrive retains only the latest three versions—`v4`, `v3`, and `v2`—and automatically deletes older versions from both PostgreSQL and Supabase Storage. Every retained version counts toward the 15 MB quota, and clicking Restore on `v2` promotes it as active version `v5`."

---

### Scene 6 — `1:55 – 2:15` | 10-Minute Expiring Share Link & Deletion

**Exact Browser Actions:**
1. Return to **My Files (`/files`)** and click the **Share** icon on `abes-notes.pdf`.
2. Click **Generate 10-Min Link** → highlight the `10:00` countdown timer and the `/s/:token` link (note that no Supabase Storage URL is exposed).
3. Copy and open the share link in a new incognito window → show the public share card with countdown and download the file without logging in.
4. *(Optional if time permits)* Return to **My Files**, delete a test file, and note that storage quota is immediately freed.

**Narration to Speak:**
> "To share externally, CampusDrive generates a 256-bit cryptographically random `/s/:token` link that expires after exactly 10 minutes. Opening the link in an incognito window lets any recipient download the file without exposing private Supabase Storage URLs. Once the 10-minute TTL expires, the backend rejects access with HTTP 410 Gone. Deleting a file also removes its stored objects and releases the occupied quota."

---

### Scene 7 — `2:15 – 2:40` | Activity Logs & Cloud Architecture Wrap-Up

**Exact Browser Actions:**
1. Click **Activity Logs (`/activity`)** in the sidebar to show the tenant-isolated audit trail (`UPLOAD`, `VERSION_UPLOAD`, `DOWNLOAD`, `RESTORE`, `SHARE_CREATE`, `SHARE_DOWNLOAD`).
2. Switch to a browser tab showing `docs/architecture-diagram.png` (or GitHub repo `README.md`).
3. Wrap up clearly.

**Narration to Speak:**
> "Finally, the Activity Logs page gives each workspace a strictly isolated audit trail of every upload, download, share, restoration, and deletion with user and timestamp details. To summarize our cloud architecture: the React frontend runs on a Render Static Site, the Express API runs on a Render Web Service, relational metadata lives in Supabase PostgreSQL, file objects are stored privately in Supabase Storage, and source code is hosted on GitHub—100% free tier. Thank you!"

---

## OBS Studio Recording Guide (Windows)

### 1. Recommended 1080p Video Settings (`File → Settings`)
- **Video Tab**:
  - **Base (Canvas) Resolution:** `1920x1080`
  - **Output (Scaled) Resolution:** `1920x1080`
  - **Downscale Filter:** `Lanczos (Sharpened scaling, 36 samples)`
  - **Common FPS Values:** `30` (smooth and keeps file size small)
- **Output Tab (`Output Mode: Simple`)**:
  - **Recording Quality:** `High Quality, Medium File Size` (or `Advanced → x264 / NVENC`, `Rate Control: CBR`, `Bitrate: 6000 Kbps`, `Keyframe Interval: 2 s`)
  - **Recording Format:** `MPEG-4 (.mp4)` *(or record as `.mkv` and use `File → Remux Recordings` to convert cleanly to `.mp4` so a crash never corrupts the file)*
  - **Encoder:** Hardware (`NVENC H.264` / `AMD HW H.264` / `QuickSync H.264`) or `Software (x264)` if no GPU encoder is listed.

### 2. Microphone & Audio Settings (`File → Settings → Audio`)
- **Sample Rate:** `48 kHz`
- **Channels:** `Stereo`
- **Desktop Audio:** Disable (`Disabled`) if you have background notifications, or keep low (`-20 dB`) so browser clicks don't overpower your voice.
- **Mic/Auxiliary Audio:** Select your headset/laptop microphone.
- **Audio Filters** (Click the gear icon next to Mic in the **Audio Mixer** → **Filters**):
  1. **Noise Suppression** → Method: `RNNoise (good quality, more CPU usage)` (removes fan noise).
  2. **Gain** → adjust so normal speaking peaks in the **yellow zone (`-12 dB` to `-6 dB`)**, never hitting red (`0 dB`).
  3. **Limiter** → Threshold `-3.0 dB` to prevent clipping.

### 3. Scene Source Setup & Saving Final MP4
1. Under **Sources**, click **+** → **Window Capture** (select your Chrome/Edge browser window) or **Display Capture** (if switching between browser and architecture PNG/terminal).
2. Click **Start Recording**, do a 5-second audio test first to verify your voice is clear, then record the 2m 40s walkthrough.
3. Click **Stop Recording**.
4. Open **File → Show Recordings** (usually `C:\Users\<You>\Videos`) and verify the saved `.mp4` plays cleanly with audio (`duration between 2:00 and 3:00`). Rename it to `CampusDrive-2500320100216-Demo.mp4`.

---

## Uploading to Google Drive & Sharing Correctly

1. Open [Google Drive](https://drive.google.com) in your browser.
2. Click **+ New → File upload** and select `CampusDrive-2500320100216-Demo.mp4`.
3. Wait for upload and video processing to complete (verify playback in Drive preview).
4. Right-click the uploaded video → **Share → Share**.
5. Under **General access**, change **Restricted** to **Anyone with the link**.
6. Ensure the role dropdown on the right is set to **Viewer** (`Anyone with the link can view`).
7. Click **Copy link** and test opening the copied link in an **Incognito / Private browser window** to confirm evaluators can watch it without requesting access.
