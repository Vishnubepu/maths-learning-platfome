# Vees Square — Deployment & Operations Guide

## 1. Architecture Overview
- **Frontend**: React 19 + Vite + Tailwind CSS v4 + `vite-plugin-pwa` (installable PWA with Workbox precaching).
- **Backend**: Express (`server.ts`) serving both `/api/*` endpoints and Vite dev middleware (development) or `dist/` static bundle (production).
- **Database**: Cloud SQL PostgreSQL managed via Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`).
- **Authentication**:
  - Firebase Authentication (`src/lib/firebase.ts` + `firebase-admin` in `src/lib/firebase-admin.ts`) for Google Sign-In.
  - Server-side `scrypt` password hashing and HMAC-SHA256 Bearer session tokens (`src/middleware/auth.ts`).

## 2. Environment Variables
Configure the following in AI Studio Secrets or production environment (never commit secrets):

| Variable | Purpose |
| --- | --- |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Cloud SQL PostgreSQL connection |
| `AUTH_TOKEN_SECRET` | HMAC-SHA256 signing key for API session tokens |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Live Razorpay order creation & HMAC signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature validation (`POST /api/payments/webhook`) |
| `ALLOW_DEMO_AUTH` | Set `"false"` in production to disable development role quick-login |

## 3. Production Build & Start
```bash
npm run build
npm start
```
- `npm run build` compiles the client bundle (`dist/`) and bundles `server.ts` -> `server.js` via `esbuild`.
- `npm start` starts `node server.js` on port `3000`.

## 4. Video Hosting (Bunny Stream / Mux / S3+CloudFront)
- Demo lessons currently stream local H.264/AAC MP4s from `/public/videos/*.mp4`.
- In **Super Admin -> Courses & Videos**, admins can paste Bunny Stream, Mux HLS, or signed CDN video URLs directly into any lesson's video record without code changes.
