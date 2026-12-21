<div align="center">

<img src="frontend/public/images/logo-mark.png" alt="FingSpell logo" width="88" />

# FingSpell

**Learn the ASL fingerspelling alphabet with your webcam, right in the browser.**

Real-time hand recognition · Duolingo-style learning path · Finger-by-finger coaching · AI tutor

[![Live demo](https://img.shields.io/badge/Live%20demo-fingsp3ll.vercel.app-0D7F70?style=for-the-badge)](https://fingsp3ll.vercel.app)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express%205-339933?logo=node.js&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-TiDB%20Cloud-4479A1?logo=mysql&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Hands-0097A7?logo=google&logoColor=white)
![Gemini](https://img.shields.io/badge/Google-Gemini-8E75B2?logo=googlegemini&logoColor=white)
![Tests](https://img.shields.io/badge/tests-82%20passing-2EA44F)

<br />

<img src="docs/screenshots/home.png" alt="FingSpell home page" width="100%" />

</div>

---

## Table of contents

- [About](#about)
- [Features](#features)
- [Screenshots](#screenshots)
- [How recognition works](#how-recognition-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [API reference](#api-reference)
- [Database](#database)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security](#security)
- [Roadmap](#roadmap)
- [Author](#author)

---

## About

FingSpell helps beginners learn the **26 letters of the American Sign Language (ASL) fingerspelling alphabet**. You hold up your hand, the webcam watches, and the app tells you which letter it sees: in real time, with no install and no special hardware.

All hand recognition runs **on your device**. The video never leaves the browser; only results such as "target A, recognized A, correct" are saved to your account.

On top of recognition sits a complete learning loop: lessons that unlock one by one, XP and levels, daily streaks, badges, a weekly leaderboard, smart review of weak letters, spoken hints, and an AI coach you can ask anything about fingerspelling.

> **Status:** live and in active development. All 26 letters are recognized, including the motion letters **J** and **Z**.

---

## Features

### ✋ Recognition
| | |
|---|---|
| **Real-time letter recognition** | MediaPipe Hands finds 21 landmarks per hand; a custom k-nearest-neighbours classifier compares your pose with a dataset of ~1,300 labelled samples. |
| **Motion letters J and Z** | A dedicated tracker follows the pinky (J) or index fingertip (Z), resamples the path and matches it against stroke templates, with a glowing trail drawn on the camera view. |
| **Finger-by-finger coaching** | When your pose is not yet right, the fingers that are off are **highlighted in red** with a hint such as *"Curl your index finger"* or *"Straighten your thumb"*. |
| **Left- or right-handed** | Switch your dominant hand in one click; features are mirrored so both hands are recognized. |
| **Works on phones** | Portrait cameras and 4:3 webcams are normalized to the same coordinate space as the training data. |
| **Clear camera errors** | Separate guidance for "permission denied", "no camera", "camera busy in another app" and "insecure (http) page". |

### 📚 Learning
| | |
|---|---|
| **Learning path** | 5 units (A–E, F–J, K–O, P–T, U–Z), each with *Sign letters*, *Review* and *Spell words* lessons that unlock in order. |
| **Stars** | Every lesson is graded 0–3 stars by accuracy (≥ 60 / 80 / 95 %). |
| **Practice mode** | Free practice on any letter: hold the sign until the letter "fills with ink", then the card flies to the *correct* or *missed* pile. |
| **Smart review** | Picks the letters you miss most and have not practiced for the longest time (a simple spaced-repetition score). |
| **Guide** | Full ASL alphabet chart, camera set-up tips and how to make each handshape. |
| **Coach (AI tutor)** | A chat panel powered by Google Gemini that knows your weak letters and answers in English or Vietnamese. |
| **Voice** | Optional spoken prompts and praise via the Web Speech API, plus a daily practice reminder. |

### 🏆 Gamification
| | |
|---|---|
| **XP and levels** | +10 XP per correct sign, 20 + 10 × stars per lesson. Level = ⌊√(XP / 50)⌋ + 1. |
| **Daily goal** | Choose 20, 50 or 100 XP a day; progress is shown in the navigation bar. |
| **Streaks** | Counted in Vietnam time (UTC+7), with your best streak kept. |
| **Badges** | First correct sign, 3- and 7-day streaks, 100 and 500 XP, three-star lesson, complete alphabet. |
| **Weekly leaderboard** | Top 20 learners by XP since Monday. |

### 🎨 Experience
- **Light and dark themes**, remembered per browser and applied before first paint (no flash).
- **English / Vietnamese** interface.
- **Accessible**: keyboard navigation, screen-reader announcements for results, *Skip to content* link, `prefers-reduced-motion` respected.
- **Mock mode**: run the whole app without a backend; data lives in `localStorage`.

---

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/learn.png" alt="Learning path" /><p align="center"><b>Learning path</b> with up-next lesson, daily goal and letters learned</p></td>
    <td width="50%"><img src="docs/screenshots/coach-dark.png" alt="Coach in dark mode" /><p align="center"><b>Coach</b> AI tutor, shown in dark mode</p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/guide.png" alt="Guide" /><p align="center"><b>Guide</b>: the full ASL alphabet and practice tips</p></td>
    <td width="50%"><img src="docs/screenshots/progress.png" alt="Progress" /><p align="center"><b>Progress</b>: badges, weekly leaderboard, voice settings</p></td>
  </tr>
</table>

---

## How recognition works

```mermaid
flowchart LR
    A[Webcam frame] --> B[MediaPipe Hands<br/>21 landmarks / hand]
    B --> C[Feature vector<br/>126 numbers, wrist-relative]
    C --> D[Normalize<br/>aspect ratio · scale · mirror]
    D --> E{k-NN, k = 4<br/>vs. dataset}
    E -->|distance ≤ threshold| F[Letter]
    E -->|too far| G[Not sure]
    B --> H[Motion tracker<br/>fingertip path]
    H -->|matches J / Z stroke| F
    F --> I[Hold ~1 s to confirm]
    D --> J[Finger coach<br/>compare each finger with<br/>the target letter]
    J --> K[Red finger overlay + hint]
```

1. **Landmarks.** MediaPipe Hands (WebAssembly, loaded lazily from a CDN only on camera pages) returns 21 `(x, y, z)` points per hand on every video frame.
2. **Features.** Points are taken relative to the wrist, giving a 126-number vector (2 hands × 21 points × 3).
3. **Normalization.** The vector is corrected for the camera's aspect ratio (so phones match the 16:9 training data), scaled by the hand's RMS radius (Procrustes-style, so distance to the camera doesn't matter), and the left hand is mirrored onto the right.
4. **Classification.** A k-nearest-neighbours vote (k = 4) over the dataset, augmented with copies rotated ±10° and ±20° to tolerate wrist tilt. If even the nearest sample is too far away, the app answers *"not sure"* instead of guessing. The threshold comes from the dataset's own distance distribution, not from guesswork.
5. **Confirmation.** A letter only counts after it is held steadily for about a second, and the same letter cannot be scored twice without changing pose.
6. **Motion letters.** J and Z are recognized from the fingertip trajectory: once the handshape matches, the path is resampled to 24 points, normalized and compared with hook (J) and zig-zag (Z) templates.
7. **Finger coaching.** The pose is compared with the nearest sample *of the target letter*. Each finger's deviation is measured against a per-finger tolerance learned from the dataset, smoothed over frames (EMA + hysteresis) so the overlay doesn't flicker.

**Why k-NN and not a neural network?** The dataset is small, k-NN needs no training (new samples work immediately), it runs in well under a millisecond per frame in the browser, and it is explainable: knowing *which* sample is closest is exactly what makes finger-level feedback possible.

---

## Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser · Vercel"]
        UI[React 19 SPA]
        ML[MediaPipe + k-NN<br/>runs locally]
        UI --- ML
    end
    subgraph Server["Backend · Render"]
        API[Express 5 REST API]
        MW[JWT auth · rate limiting · CORS]
        SVC[Gamification service<br/>transactions]
        API --> MW --> SVC
    end
    DB[(TiDB Cloud<br/>MySQL-compatible)]
    LLM[Google Gemini API]

    UI -- "HTTPS + JWT<br/>results only, never video" --> API
    SVC --> DB
    API -- "server-side key" --> LLM
```

- **Client-side AI**: private (video stays local), free to host (no GPU server), and fast (no network round trip per frame).
- **Stateless backend**: JWT authentication, so the API can scale horizontally.
- **The backend owns the rules**: XP, streaks, badges and lesson unlocks are computed server-side inside database transactions.
- **The AI key never reaches the browser**: the backend proxies Coach requests to Gemini.

---

## Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, React Router 7, Vite 8, plain CSS with design tokens, GSAP and View Transitions for motion, Lucide icons, Inter font |
| **Computer vision** | MediaPipe Hands (WASM), custom k-NN classifier, motion-path matcher for J/Z |
| **Backend** | Node.js, Express 5, `jsonwebtoken`, `bcrypt`, `mysql2` |
| **Database** | MySQL 8 / TiDB Cloud Serverless |
| **AI** | Google Gemini (`gemini-flash-lite-latest`) via REST |
| **Browser APIs** | `getUserMedia`, `requestVideoFrameCallback`, Canvas 2D, Web Speech API, `localStorage` |
| **Quality** | `node:test` (82 tests), ESLint 10 with `react-hooks` rules |
| **Hosting** | Vercel (frontend), Render (backend), TiDB Cloud (database) |

---

## Project structure

```
.
├── backend/
│   ├── server.js                 # App entry: CORS, JSON, routes, error handler, /api/health
│   ├── config/                   # DB pool (SSL), JWT validation, transaction helper
│   ├── middleware/               # verifyToken, requireAdmin, rateLimit
│   ├── routes/                   # auth, training, practice, gamification, chat
│   ├── controllers/              # request handlers
│   ├── services/
│   │   ├── gamification.js       # XP, streaks, badges, lessons, leaderboard (DB)
│   │   ├── gamificationRules.js  # pure rule functions, unit tested
│   │   └── coach.js              # chat validation + Gemini prompt building
│   ├── schema.sql                # full schema
│   ├── migrations/               # incremental SQL migrations
│   └── scripts/                  # TiDB setup and data migration
│
├── frontend/
│   ├── public/data/sign_alphabet_dataset.json   # labelled hand samples
│   └── src/
│       ├── pages/                # Home, Learn, Lesson, Practice, Progress, Goal, Guide, Auth
│       ├── components/           # Navbar, Coach, camera tray, recognizer, hand shapes…
│       ├── context/              # Auth, Gamification, Voice, HandPreference
│       ├── hooks/                # useHandTracking, useFingerCoach, useIdleNudge
│       ├── utils/
│       │   ├── handFeatures.js       # feature extraction, normalization, k-NN
│       │   ├── motionRecognizer.js   # J / Z trajectory recognition
│       │   ├── fingerCoach.js        # per-finger feedback
│       │   ├── curriculum.js         # units, lessons, smart review
│       │   └── voice.js              # speech synthesis helpers
│       ├── services/             # api.js (REST client), mockApi.js (offline mode)
│       ├── i18n/                 # English / Vietnamese strings
│       └── motion/               # GSAP helpers
│
└── docs/screenshots/             # images used in this README
```

---

## Getting started

### Prerequisites
- **Node.js 20+** (developed on Node 24)
- **MySQL 8** locally, or a free **TiDB Cloud** cluster (not needed for mock mode)
- A webcam

### Option A: try the frontend only (no backend, no database)

```bash
git clone https://github.com/PhanKhaiDIen/sign-language.git
cd sign-language/frontend
npm install
npm run dev:mock
```

Open <http://localhost:5173>. Accounts and progress are stored in your browser. To test on a phone on the same Wi-Fi, run `npm run dev:phone` and open the HTTPS address it prints (camera access requires HTTPS).

### Option B: full stack

**1. Database**: create the tables and load the bundled recognition dataset (safe to re-run)

```bash
mysql -u root -p -e "CREATE DATABASE sign_language"
cd backend && npm install
# db.env contains DST_HOST, DST_PORT, DST_USER, DST_PASSWORD, DST_DB (keep it out of git)
node scripts/setup-tidb.js db.env
```

> The recognizer downloads its samples from the API, so this step is required: with an empty `training_samples` table the camera cannot recognize any letter.

**2. Backend**

```bash
# still inside backend/
cp .env.example .env      # then fill in the values (see below)
npm run dev               # http://localhost:5000/api/health
```

**3. Frontend**

```bash
cd ../frontend
echo "VITE_API_URL=http://localhost:5000/api" > .env.local
npm install
npm run dev               # http://localhost:5173
```

**4. (Optional) Make yourself admin**, to record new training samples at `/canvas`:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

---

## Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | ✅ | Long random string (≥ 32 characters). The server refuses to start with the example value. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | ✅ | MySQL / TiDB connection. |
| `DB_SSL` | | `true` for cloud databases. |
| `DB_SSL_CA` | | Path to a CA file, or `system` for TiDB Cloud's public certificate. |
| `CORS_ORIGIN` | prod | Comma-separated list of allowed frontend origins. Unset means localhost only. |
| `TRUST_PROXY` | prod | Set to `1` behind a reverse proxy (Render, Nginx) so rate limits use the real client IP. |
| `GEMINI_API_KEY` | | Enables the Coach. Free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). |
| `GEMINI_MODEL` | | Defaults to `gemini-flash-lite-latest`. |
| `NODE_ENV` | prod | `production` enables strict checks. |
| `PORT` | | Defaults to `5000`. |

### Frontend

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend base URL, e.g. `https://your-api.onrender.com/api`. Baked in at **build** time. |
| `VITE_USE_MOCK` | `true` to run without a backend (set automatically by `npm run dev:mock`). |

---

## API reference

Base URL: `/api`. Authenticated routes expect `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | rate-limited | Create an account |
| `POST` | `/auth/login` | rate-limited | Log in, returns a JWT (valid 7 days) |
| `GET` | `/training-samples` | public | Download the recognition dataset |
| `POST` | `/training-samples/bulk` | admin | Upload samples (`?replace=true` to overwrite) |
| `DELETE` | `/training-samples` | admin | Clear the dataset |
| `POST` | `/practice/results` | user | Save one attempt and award XP |
| `GET` | `/practice/stats` | user | Per-letter accuracy |
| `GET` | `/me/summary` | user | XP, level, streak, daily goal, lessons, badges |
| `PATCH` | `/me/settings` | user | Change the daily goal |
| `POST` | `/lessons/:lessonId/complete` | user | Finish a lesson and receive stars |
| `GET` | `/leaderboard/weekly` | public | Weekly top 20 |
| `POST` | `/chat` | user | Ask the Coach |
| `GET` | `/health` | public | Server and database status |

---

## Database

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

`xp_events` is an append-only log: today's XP, the weekly leaderboard and the daily cap are all computed from it. Every write that changes XP runs inside a single transaction.

---

## Testing

```bash
cd frontend && npm test && npm run lint && npm run build
cd backend  && npm test
```

| Suite | Tests | Covers |
|---|---|---|
| Frontend | 53 | feature normalization across camera shapes, distance and rotation; k-NN; J/Z motion paths; finger coaching; curriculum and unlock rules; voice selection; mock API |
| Backend | 29 | XP, level, star and streak rules; badge logic; transactions and rollback; rate limiting; JWT secret validation; Coach input validation; server routes |

---

## Deployment

| Part | Service | Notes |
|---|---|---|
| Frontend | **Vercel** | Root `frontend/`, build `npm run build`, output `dist/`. `vercel.json` rewrites all paths to `index.html` so deep links work. Set `VITE_API_URL`, then redeploy **Production**. |
| Backend | **Render** | Root `backend/`, start `npm start`. Set the variables above, including `CORS_ORIGIN` (your Vercel domain) and `TRUST_PROXY=1`. |
| Database | **TiDB Cloud** | `DB_SSL=true`, `DB_SSL_CA=system`. `backend/scripts/setup-tidb.js` creates the schema and seeds the dataset. |

> Render's free tier sleeps after 15 minutes of inactivity; the first request afterwards can take up to a minute.

---

## Security

- Passwords hashed with **bcrypt**; nothing is stored in plain text.
- **JWT** signed with HS256; production refuses weak or example secrets.
- **Admin rights are re-read from the database** on every admin request, so demoting a user takes effect immediately.
- **Rate limiting** on login, registration, practice results, lesson completion and chat.
- **Parameterized SQL** everywhere (no string concatenation).
- **Strict CORS** allow-list.
- **Coach hardening**: limited message count and length, app context marked as untrusted data to resist prompt injection, API key kept server-side.
- **Privacy by design**: webcam video is processed locally and never uploaded.
- **Anti-farming**: since scoring happens in the browser, XP is capped at 500 per day.

---

## Roadmap

- [ ] Vietnamese Sign Language (VSL) alphabet, including Ă, Â, Đ, Ê, Ô, Ơ, Ư
- [ ] Two-way interpreter: fingerspelling → text → speech, and speech → hand shapes
- [ ] Installable PWA with push reminders
- [ ] Real-time multiplayer spelling duels
- [ ] Classroom mode for teachers
- [ ] Personal calibration: learn from each user's own hand over time
- [ ] Server-side re-scoring of landmarks to harden the leaderboard
- [ ] End-to-end tests with Playwright

---

## Acknowledgements

- [MediaPipe Hands](https://developers.google.com/mediapipe) by Google for hand landmark detection.
- ASL alphabet chart from the Gérard Aflague Collection.
- The Deaf community, whose language this app is a small doorway into. FingSpell teaches fingerspelling only; full ASL is a rich language with its own grammar, best learned from Deaf teachers.

---

## Author

**Phan Khải Điền**

- GitHub: [@PhanKhaiDIen](https://github.com/PhanKhaiDIen)
- Email: [phankhaidien252@gmail.com](mailto:phankhaidien252@gmail.com)

<div align="center">
<sub>© 2026 Phan Khải Điền. All rights reserved.</sub>
</div>
