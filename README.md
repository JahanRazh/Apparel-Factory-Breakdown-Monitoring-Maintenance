# JK GARMENT — AF-BMMS

**Apparel Factory Breakdown Monitoring & Maintenance Management System**

A centralized web-based maintenance management platform built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Recharts**, **Lucide Icons**, and **Firebase (Authentication + Cloud Firestore + Admin SDK)** designed for **Vercel Free + Firebase Spark Plan** deployment.

---

## Implemented Modules (Phases 1–7)

- **Authentication & RBAC (Phase 1)**: Branded JK Garment login, Show/Hide password, Remember Me (1-day / 14-day HTTP-only session cookies), Forgot Password, CLI Super Admin provisioning (`scripts/create-super-admin.ts`), English & Sinhala (`සිංහල`) UI, Light/Dark mode, and protected Dashboard.
- **Users, Roles, Modules, Lines & Machines (Phase 2)**: Super Admin user provisioning, configurable RBAC roles & permissions, expandable `Factory → Production Module → Production Line → Machine` hierarchy, machine lifecycle & history, and System Settings (configurable machine types).
- **Mechanic Management (Phase 3)**: Mechanic directory, configurable technical skills catalog & per-skill proficiencies, module assignments, and live availability tracking (`Available`, `Busy`, `On Break`, `Off Duty`, `Inactive`).
- **Breakdown Reporting & Smart Assignment (Phase 4)**: Auto-referenced breakdown tickets, auto-populated machine types, duplicate active ticket prevention, compressed optional photo attachments, Smart Mechanic Suitability Scoring (`Skill 40% · Availability 25% · Proximity 20% · Workload 15%`), automatic/approval/manual modes, mechanic accept/reject, and timeout escalation.
- **Mechanic Workbench, Repair Tracking & Downtime (Phase 5)**: 9-stage repair tracking pipeline, diagnosis/actions/parts logging, supervisor completion verification, repair audit timeline, and real timestamp-based downtime & MTTR calculations.
- **Spare Parts, Notifications, Reports & Audit Logs (Phase 6)**: Spare parts inventory, low-stock alerts, stock movements, mechanic part requests & approvals, in-website notifications center + header unread badge, Recharts analytics + CSV exportable reports, and Super Admin audit logs.
- **Hardening, Optimization & Deployment (Phase 7)**: Security response headers (`next.config.ts`), Firestore field projections (`.select(...)`) excluding base64 images from list/analytics queries, bounded/debounced client listeners for Spark Plan read quotas, and automated verification suite (`npm run test:verify`).

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure Firebase Client & Admin credentials.
3. Enable **Authentication → Email/Password** and **Cloud Firestore** in the Firebase Console.
4. Deploy Firestore rules & indexes:
   ```bash
   firebase deploy --only firestore
   ```
5. Provision the initial Super Admin account:
   ```bash
   npm run setup:super-admin
   ```
   Remove `SUPER_ADMIN_PASSWORD` from `.env.local` and delete any local `servicekey.json` file once verified.

---

## Verification & Testing

```bash
npm run test:verify   # Validators, scoring engine, downtime math, analytics, i18n parity & secret audit
npm run typecheck     # Strict TypeScript check
npm run lint          # ESLint check
npm run build         # Production Next.js build
```

---

## Vercel Free + Firebase Spark Deployment Guide

1. **Pre-Deployment Security Cleanup**:
   - Confirm `.env.local` and `servicekey.json` are NOT committed (`.gitignore` & `.vercelignore` block them).
   - Confirm `SUPER_ADMIN_PASSWORD` is cleared from `.env.local`.
2. **Deploy Firestore Rules & Indexes**:
   ```bash
   firebase deploy --only firestore
   ```
3. **Import Project in Vercel**:
   - Push the repository to GitHub/GitLab/Bitbucket and import it in **Vercel (Hobby / Free tier)**.
   - Add all environment variables from `.env.example` in **Vercel → Project Settings → Environment Variables** (exclude `SUPER_ADMIN_PASSWORD`):
     - `NEXT_PUBLIC_FIREBASE_API_KEY`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
     - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
     - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
     - `NEXT_PUBLIC_FIREBASE_APP_ID`
     - `FIREBASE_PROJECT_ID`
     - `FIREBASE_CLIENT_EMAIL`
     - `FIREBASE_PRIVATE_KEY` *(paste with `\n` preserved)*
     - `AUTH_SESSION_COOKIE_NAME=af_bmms_session`
     - `AUTH_SESSION_DAYS_DEFAULT=1`
     - `AUTH_SESSION_DAYS_REMEMBER=14`
4. **Authorize Vercel Domain in Firebase Auth**:
   - In **Firebase Console → Authentication → Settings → Authorized domains**, add your `*.vercel.app` (and any custom) domain.
5. **Deploy & Verify**:
   - Deploy from Vercel, verify `https://<your-domain>/api/health` returns `"clientConfigured": true, "adminConfigured": true`, and sign in at `/login`.
