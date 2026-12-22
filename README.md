<div align="center">

<a href="https://fingsp3ll.vercel.app">
  <img src="frontend/public/images/logo-mark.png" alt="FingSpell" width="96" />
</a>

<h1>FingSpell</h1>

<h3>Learn the ASL fingerspelling alphabet with nothing but your webcam.</h3>

<p>
  Real-time hand recognition in the browser · a Duolingo-style learning path ·<br/>
  finger-by-finger coaching · an AI tutor · all 26 letters, including the motion letters J and Z
</p>

<p>
  <a href="https://fingsp3ll.vercel.app"><img src="https://img.shields.io/badge/Try%20it%20live-fingsp3ll.vercel.app-0D7F70?style=for-the-badge&logo=vercel&logoColor=white" alt="Try it live" /></a>
  &nbsp;
  <a href="https://fingsp3ll.vercel.app/demo/fingspell-demo.mp4"><img src="https://img.shields.io/badge/Watch-1--minute%20tour-18181B?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch the 1-minute tour" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/MySQL-TiDB%20Cloud-4479A1?logo=mysql&logoColor=white" alt="MySQL / TiDB" />
  <img src="https://img.shields.io/badge/MediaPipe-Hands-0097A7?logo=google&logoColor=white" alt="MediaPipe Hands" />
  <img src="https://img.shields.io/badge/Gemini-AI%20tutor-8E75B2?logo=googlegemini&logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/tests-82%20passing-2EA44F" alt="82 tests passing" />
</p>

<img src="docs/demo/tour.gif" alt="FingSpell home page tour" width="100%" />

</div>

<br/>

## ✨ At a glance

<table>
  <tr>
    <td align="center" width="33%">
      <h3>🖐️</h3>
      <b>Sees your hand</b><br/>
      <sub>21 hand landmarks per frame, classified on-device in a couple of milliseconds. Your video never leaves the browser.</sub>
    </td>
    <td align="center" width="33%">
      <h3>🎯</h3>
      <b>Tells you what to fix</b><br/>
      <sub>Wrong fingers glow red with a hint like <i>"Curl your index finger"</i>, not just "try again".</sub>
    </td>
    <td align="center" width="33%">
      <h3>🏆</h3>
      <b>Keeps you coming back</b><br/>
      <sub>Lessons, stars, XP, levels, streaks, badges and a weekly leaderboard.</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <h3>✍️</h3>
      <b>All 26 letters</b><br/>
      <sub>Static handshapes plus J and Z, tracked live from your fingertip's path.</sub>
    </td>
    <td align="center">
      <h3>💬</h3>
      <b>Ask the Coach</b><br/>
      <sub>An AI tutor that knows your weak letters and replies in English or Vietnamese.</sub>
    </td>
    <td align="center">
      <h3>🌗</h3>
      <b>Made with care</b><br/>
      <sub>Light and dark themes, two languages, voice prompts, keyboard and screen-reader friendly.</sub>
    </td>
  </tr>
</table>

---

## 🎬 Demo

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/demo/learn.gif" alt="Learning path" />
      <p align="center"><b>Learning path</b><br/><sub>Lessons unlock one by one; the side panel shows what's next, today's goal and letters learned.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/demo/coach.gif" alt="Coach AI tutor" />
      <p align="center"><b>Coach</b><br/><sub>Ask anything about fingerspelling and get a short, focused answer.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/demo/theme.gif" alt="Dark mode and Vietnamese" />
      <p align="center"><b>Dark mode · Tiếng Việt</b><br/><sub>One click to switch theme or language; both are remembered.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/demo/signup.gif" alt="Sign up and daily goal" />
      <p align="center"><b>Sign up in seconds</b><br/><sub>Create an account, pick a daily XP goal, start learning.</sub></p>
    </td>
  </tr>
</table>

> 🎥 **Camera recognition** has to be seen with a real webcam, so it isn't in these recordings. [Open the live app](https://fingsp3ll.vercel.app/predictor) and try it: no account needed.

<details>
<summary><b>📸 More screenshots</b></summary>
<br/>

| Learning path | Guide | Progress |
|:-:|:-:|:-:|
| <img src="docs/screenshots/learn.png" alt="Learning path" /> | <img src="docs/screenshots/guide.png" alt="Guide" /> | <img src="docs/screenshots/progress.png" alt="Progress" /> |

</details>

---

## 🧭 Table of contents

[How it works](#-how-recognition-works) · [Features](#-features) · [Architecture](#-architecture) · [Tech stack](#-tech-stack) · [Quick start](#-quick-start) · [Project structure](#-project-structure) · [API](#-api-reference) · [Database](#-database) · [Testing](#-testing) · [Deployment](#-deployment) · [Security](#-security) · [Roadmap](#-roadmap)

---

## 🧠 How recognition works

```mermaid
flowchart LR
    A[📷 Webcam frame] --> B[MediaPipe Hands<br/>21 landmarks / hand]
    B --> C[Feature vector<br/>126 numbers, wrist-relative]
    C --> D[Normalize<br/>aspect ratio · scale · mirror]
    D --> E{k-NN · k = 4}
    E -->|close enough| F[✅ Letter]
    E -->|too far| G[🤔 Not sure]
    B --> H[Motion tracker<br/>fingertip path]
    H -->|J / Z stroke| F
    F --> I[Hold ~1 s to confirm]
    D --> J[Finger coach]
    J --> K[🔴 Red finger + hint]
```

| Step | What happens | Why it matters |
|---|---|---|
| **1 · Landmarks** | MediaPipe Hands (WebAssembly, lazy-loaded only on camera pages) returns 21 `(x, y, z)` points per hand. | Heavy model work runs locally, free and private. |
| **2 · Features** | Points become relative to the wrist: a 126-number vector (2 hands × 21 × 3). | Hand position in the frame no longer matters. |
| **3 · Normalize** | Corrected for camera aspect ratio, scaled by the hand's RMS radius (Procrustes-style), left hand mirrored. | Phones, laptops, near or far, left- or right-handed: same result. |
| **4 · Classify** | k-nearest-neighbours vote over ~1,300 samples, augmented with ±10° / ±20° rotations. A data-driven distance threshold rejects unclear poses. | Says *"not sure"* instead of guessing wrong. |
| **5 · Confirm** | A letter counts only after being held steadily for about a second. | No accidental scores while moving between letters. |
| **6 · Motion** | For J and Z, the fingertip path is resampled to 24 points and matched to hook and zig-zag templates. | Completes the alphabet: 26 / 26. |
| **7 · Coach** | Your pose is compared with the nearest sample *of the target letter*, finger by finger, against tolerances learned from the data, smoothed with EMA and hysteresis. | Specific, flicker-free feedback. |

> **Why k-NN and not a neural network?** The dataset is small, k-NN needs no training (new samples work instantly), takes about 1.4 ms per frame (median, measured in Node.js), and is **explainable**: knowing which sample is closest is exactly what makes finger-level feedback possible.

---

## 🚀 Features

<details open>
<summary><b>✋ Recognition</b></summary>

- **Real-time recognition** of the 24 static letters with a custom k-NN classifier.
- **Motion letters J and Z**, tracked from the fingertip trajectory with a glowing trail on screen.
- **Finger-by-finger coaching**: the fingers that are off are highlighted in red, with *curl / straighten / adjust* hints.
- **Left- or right-handed** mode in one click.
- **Works on phones**: portrait and 4:3 cameras are mapped to the 16:9 space of the training data.
- **Helpful camera errors** for permission denied, no camera, camera busy in another app, and insecure (http) pages.
</details>

<details open>
<summary><b>📚 Learning</b></summary>

- **Learning path**: 5 units (A–E … U–Z), each with *Sign letters*, *Review* and *Spell words* lessons that unlock in order.
- **Stars** per lesson: ≥ 60 / 80 / 95 % accuracy for 1 / 2 / 3 stars.
- **Practice mode**: hold the sign until the letter fills with ink; the card flies to the *correct* or *missed* pile.
- **Smart review**: prioritizes letters you miss most and haven't practiced for longest (a spaced-repetition score).
- **Guide**: full ASL chart, camera set-up tips and how each handshape is made.
- **Coach**: AI tutor powered by Google Gemini, aware of your weak letters.
- **Voice**: spoken prompts and praise (Web Speech API) and a daily reminder.
</details>

<details open>
<summary><b>🏆 Gamification</b></summary>

| Mechanic | Rule |
|---|---|
| XP | +10 per correct sign · 20 + 10 × stars per lesson · capped at 500 / day |
| Level | ⌊√(XP / 50)⌋ + 1 |
| Daily goal | 20, 50 or 100 XP, with a progress bar in the navigation |
| Streak | Consecutive days in Vietnam time (UTC+7), best streak kept |
| Badges | First sign · 3- and 7-day streak · 100 and 500 XP · three-star lesson · complete alphabet |
| Leaderboard | Weekly top 20, resets every Monday |
</details>

<details open>
<summary><b>🎨 Experience</b></summary>

- Light and dark themes, applied before first paint (no flash).
- English / Vietnamese interface.
- Accessible: keyboard navigation, live regions for results, *Skip to content*, `prefers-reduced-motion`.
- **Mock mode**: the whole app runs without a backend for demos and UI work.
</details>

---

## 🏗️ Architecture

```mermaid
flowchart TB
    subgraph Browser["🌐 Browser · Vercel"]
        UI[React 19 SPA]
        ML[MediaPipe + k-NN<br/>runs locally]
        UI --- ML
    end
    subgraph Server["⚙️ Backend · Render"]
        API[Express 5 REST API]
        MW[JWT · rate limiting · CORS]
        SVC[Gamification service<br/>DB transactions]
        API --> MW --> SVC
    end
    DB[(🗄️ TiDB Cloud<br/>MySQL-compatible)]
    LLM[✨ Google Gemini]

    UI -- "HTTPS + JWT · results only, never video" --> API
    SVC --> DB
    API -- "server-side key" --> LLM
```

- **AI on the client**: private, free to host (no GPU server), no network delay per frame.
- **Stateless API**: JWT auth, so it scales horizontally.
- **Server owns the rules**: XP, streaks, badges and unlocks are computed in database transactions.
- **Secrets stay on the server**: the backend proxies Coach requests to Gemini.

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 · React Router 7 · Vite 8 · CSS design tokens · GSAP · View Transitions · Lucide icons |
| **Computer vision** | MediaPipe Hands (WASM) · custom k-NN · trajectory matcher for J/Z |
| **Backend** | Node.js · Express 5 · jsonwebtoken · bcrypt · mysql2 |
| **Database** | MySQL 8 / TiDB Cloud Serverless |
| **AI** | Google Gemini (`gemini-flash-lite-latest`) |
| **Browser APIs** | getUserMedia · requestVideoFrameCallback · Canvas 2D · Web Speech · localStorage |
| **Quality** | node:test (82 tests) · ESLint 10 + react-hooks |
| **Hosting** | Vercel · Render · TiDB Cloud |

---

## ⚡ Quick start

### Option A: frontend only, in 30 seconds (no backend, no database)

```bash
git clone https://github.com/PhanKhaiDIen/sign-language.git
cd sign-language/frontend
npm install
npm run dev:mock        # → http://localhost:5173
```

Accounts and progress live in your browser. Testing on a phone? `npm run dev:phone` serves over HTTPS on your LAN (cameras require HTTPS).

### Option B: full stack

<details>
<summary><b>Show steps</b></summary>
<br/>

**Prerequisites:** Node.js 20+, MySQL 8 (or a free TiDB Cloud cluster), a webcam.

**1. Database**: create the tables and load the bundled recognition dataset (safe to re-run)

```bash
mysql -u root -p -e "CREATE DATABASE sign_language"
cd backend && npm install
# db.env holds DST_HOST, DST_PORT, DST_USER, DST_PASSWORD, DST_DB (git-ignored)
node scripts/setup-tidb.js db.env
```

> The recognizer downloads its samples from the API: with an empty `training_samples` table, no letter can be recognized.

**2. Backend**

```bash
cp .env.example .env    # fill in the values below
npm run dev             # → http://localhost:5000/api/health
```

**3. Frontend**

```bash
cd ../frontend
echo "VITE_API_URL=http://localhost:5000/api" > .env.local
npm install
npm run dev             # → http://localhost:5173
```

**4. Optional: become admin** to record new samples at `/canvas`

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```
</details>

<details>
<summary><b>Environment variables</b></summary>
<br/>

**Backend (`backend/.env`)**

| Variable | Required | Description |
|---|:-:|---|
| `JWT_SECRET` | ✅ | ≥ 32 random characters; the example value is rejected |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | ✅ | MySQL / TiDB connection |
| `DB_SSL` | | `true` for cloud databases |
| `DB_SSL_CA` | | CA file path, or `system` for TiDB Cloud |
| `CORS_ORIGIN` | prod | Allowed frontend origins, comma-separated |
| `TRUST_PROXY` | prod | `1` behind Render / Nginx so rate limits see real IPs |
| `GEMINI_API_KEY` | | Enables the Coach ([free key](https://aistudio.google.com/apikey)) |
| `GEMINI_MODEL` | | Default `gemini-flash-lite-latest` |
| `NODE_ENV` | prod | `production` turns on strict checks |
| `PORT` | | Default `5000` |

**Frontend**

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend base URL, baked in at **build** time |
| `VITE_USE_MOCK` | `true` to run without a backend (set by `npm run dev:mock`) |
</details>

---

## 📁 Project structure

```
.
├── backend/
│   ├── server.js                  # entry: CORS, JSON, routes, error handler, /api/health
│   ├── config/                    # DB pool (SSL), JWT validation, transaction helper
│   ├── middleware/                # verifyToken · requireAdmin · rateLimit
│   ├── routes/ · controllers/     # REST endpoints
│   ├── services/
│   │   ├── gamification.js        # XP, streaks, badges, lessons, leaderboard
│   │   ├── gamificationRules.js   # pure, unit-tested rules
│   │   └── coach.js               # chat validation + Gemini prompt
│   ├── schema.sql · migrations/   # database schema
│   └── scripts/                   # TiDB setup and data migration
│
├── frontend/
│   ├── public/data/               # labelled hand samples (JSON)
│   └── src/
│       ├── pages/                 # Home · Learn · Lesson · Practice · Progress · Goal · Guide · Auth
│       ├── components/            # Navbar · Coach · camera tray · recognizer · hand shapes
│       ├── context/               # Auth · Gamification · Voice · HandPreference
│       ├── hooks/                 # useHandTracking · useFingerCoach · useIdleNudge
│       ├── utils/                 # handFeatures (k-NN) · motionRecognizer · fingerCoach · curriculum · voice
│       ├── services/              # REST client · offline mock API
│       └── i18n/                  # English / Vietnamese
│
└── docs/                          # demo GIFs and screenshots
```

---

## 🔌 API reference

<details>
<summary><b>13 endpoints</b> (base <code>/api</code>, auth via <code>Authorization: Bearer &lt;token&gt;</code>)</summary>
<br/>

| Method | Endpoint | Auth | Description |
|---|---|:-:|---|
| `POST` | `/auth/register` | 🚦 | Create an account |
| `POST` | `/auth/login` | 🚦 | Log in, returns a JWT (7 days) |
| `GET` | `/training-samples` | | Recognition dataset |
| `POST` | `/training-samples/bulk` | 🛡️ | Upload samples (`?replace=true` to overwrite) |
| `DELETE` | `/training-samples` | 🛡️ | Clear the dataset |
| `POST` | `/practice/results` | 🔒 | Save an attempt, award XP |
| `GET` | `/practice/stats` | 🔒 | Per-letter accuracy |
| `GET` | `/me/summary` | 🔒 | XP, level, streak, goal, lessons, badges |
| `PATCH` | `/me/settings` | 🔒 | Change the daily goal |
| `POST` | `/lessons/:lessonId/complete` | 🔒 | Finish a lesson, get stars |
| `GET` | `/leaderboard/weekly` | | Weekly top 20 |
| `POST` | `/chat` | 🔒 | Ask the Coach |
| `GET` | `/health` | | Server and database status |

🚦 rate-limited · 🔒 signed-in user · 🛡️ admin
</details>

---

## 🗄️ Database

<details>
<summary><b>Schema diagram</b></summary>
<br/>

```mermaid
erDiagram
    users ||--o| user_stats : has
    users ||--o{ practice_results : records
    users ||--o{ xp_events : earns
    users ||--o{ lesson_progress : completes
    users ||--o{ user_achievements : unlocks

    users {
        int id PK
        varchar username
        varchar email UK
        varchar password_hash
        enum role
    }
    user_stats {
        int user_id PK
        bigint xp
        int streak_current
        int streak_best
        date last_active_date
        tinyint daily_goal
    }
    practice_results {
        int id PK
        int user_id FK
        varchar target_label
        varchar predicted_label
        bool is_correct
        double distance
    }
    xp_events {
        bigint id PK
        int user_id FK
        int amount
        varchar source
        datetime created_at
    }
    lesson_progress {
        int user_id PK
        varchar lesson_id PK
        tinyint stars
    }
    user_achievements {
        int user_id PK
        varchar achievement_id PK
        datetime unlocked_at
    }
    training_samples {
        int id PK
        varchar label
        json features
    }
```

`xp_events` is an append-only log: today's XP, the weekly leaderboard and the daily cap are all derived from it. Every XP change runs in a single transaction.
</details>

---

## 🧪 Testing

```bash
cd frontend && npm test && npm run lint && npm run build
cd backend  && npm test
```

| Suite | Tests | Covers |
|---|:-:|---|
| Frontend | **53** | normalization across camera shapes, distance and rotation · k-NN · J/Z paths · finger coaching · curriculum · voice · mock API |
| Backend | **29** | XP, level, star and streak rules · badges · transactions and rollback · rate limiting · JWT validation · Coach input · routes |

---

## ☁️ Deployment

| Part | Service | Notes |
|---|---|---|
| Frontend | **Vercel** | Root `frontend/` · `npm run build` → `dist/` · `vercel.json` rewrites deep links · set `VITE_API_URL` and redeploy **Production** |
| Backend | **Render** | Root `backend/` · `npm start` · set the variables above incl. `CORS_ORIGIN` and `TRUST_PROXY=1` |
| Database | **TiDB Cloud** | `DB_SSL=true` · `DB_SSL_CA=system` · seed with `scripts/setup-tidb.js` |

> Render's free tier sleeps after 15 idle minutes; the first request afterwards can take up to a minute.

---

## 🔐 Security

| | |
|---|---|
| 🔑 **Passwords** | bcrypt hashes, never stored in plain text |
| 🎫 **Tokens** | HS256 JWT; production refuses weak or example secrets |
| 🛡️ **Admin** | role re-checked in the database on every admin request |
| 🚦 **Rate limits** | login, sign-up, results, lessons and chat |
| 💉 **SQL** | parameterized queries everywhere |
| 🌍 **CORS** | strict allow-list |
| 🤖 **Coach** | bounded input, app context marked untrusted (prompt-injection resistant), key kept server-side |
| 👁️ **Privacy** | webcam video is processed locally and never uploaded |
| 🎮 **Fair play** | XP capped at 500 / day because scoring happens client-side |

---

## 🗺️ Roadmap

- [x] Real-time recognition of all 26 letters, including J and Z
- [x] Learning path, gamification and leaderboard
- [x] Finger-by-finger coaching
- [x] AI Coach, voice prompts, dark mode, Vietnamese UI
- [ ] Vietnamese Sign Language (VSL) alphabet: Ă, Â, Đ, Ê, Ô, Ơ, Ư
- [ ] Two-way interpreter: fingerspelling ↔ text ↔ speech
- [ ] Installable PWA with push reminders
- [ ] Real-time spelling duels with friends
- [ ] Classroom mode for teachers
- [ ] Personal calibration that adapts to each user's hand
- [ ] Server-side re-scoring to harden the leaderboard

---

## 🙏 Acknowledgements

- [MediaPipe Hands](https://developers.google.com/mediapipe) by Google for hand landmark detection.
- ASL alphabet chart from the Gérard Aflague Collection.
- The Deaf community, whose language this app is a small doorway into. FingSpell teaches fingerspelling only; full ASL is a rich language with its own grammar, best learned from Deaf teachers.

---

<div align="center">

### 👋 Author

**Phan Khải Điền**

[![GitHub](https://img.shields.io/badge/GitHub-PhanKhaiDIen-181717?logo=github)](https://github.com/PhanKhaiDIen)
[![Email](https://img.shields.io/badge/Email-phankhaidien252%40gmail.com-EA4335?logo=gmail&logoColor=white)](mailto:phankhaidien252@gmail.com)

<sub>If FingSpell helped you, consider giving the repo a ⭐</sub>

<br/><br/>

<sub>© 2026 Phan Khải Điền. All rights reserved.</sub>

</div>
