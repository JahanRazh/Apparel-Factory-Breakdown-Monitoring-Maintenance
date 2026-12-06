# JK GARMENT — AF-BMMS

**Apparel Factory Breakdown Monitoring & Maintenance Management System**

A centralized web-based maintenance management platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Firebase (Auth + Cloud Firestore + Admin SDK)** designed for Vercel Free + Firebase Spark Plan deployment.

## Phase 1 Scope (Completed)

- Next.js App Router + TypeScript + Tailwind CSS + Lucide React setup
- Firebase Client SDK, Server-only Firebase Admin SDK, and Firestore Security Rules (`firestore.rules`)
- Server-verified HTTP-only session cookie authentication (`/api/auth/session`)
- Role-Based Access Control (RBAC) foundation (`super_admin`, `maintenance_manager`, `supervisor`, `operator`, `mechanic`)
- Branded Admin Login Panel (`/login`) with:
  - Email & Password authentication
  - Show/hide password toggle
  - Remember Me (1 day vs 14-day server session)
  - Client & server validation + localized error messages
  - English & Sinhala (`සිංහල`) language switcher
  - Light & Dark theme toggle
- Forgot Password flow (`/forgot-password`)
- Secure CLI Super Admin provisioning (`scripts/create-super-admin.ts`)
- Protected Super Admin Dashboard (`/dashboard`) backed by live Cloud Firestore counts and empty states

## Firebase Setup (Spark Plan)

1. Create a Firebase project on the Spark Plan.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a **Cloud Firestore** database.
4. Deploy `firestore.rules` and `firestore.indexes.json` using Firebase CLI (`firebase deploy --only firestore`).
5. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_FIREBASE_*` values from **Project Settings → General → Your Apps (Web)**
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` from **Project Settings → Service Accounts → Generate new private key**
   - `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMPLOYEE_ID`
6. Provision the initial Super Admin account:
   ```bash
   npm run setup:super-admin
   ```
7. Remove `SUPER_ADMIN_PASSWORD` from `.env.local` after initial provisioning.

## Local Development & Verification

```bash
npm run dev
npm run typecheck
npm run lint
npm run build
```
