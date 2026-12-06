# JK GARMENT — AF-BMMS

**Apparel Factory Breakdown Monitoring & Maintenance Management System**

> A centralized, real-time, web-only enterprise maintenance platform engineered for **JK Garment** to minimize sewing floor downtime, intelligently dispatch mechanics, track 9-stage repairs, control spare parts inventory, and deliver live factory analytics on **Firebase Spark (Free)** + **Vercel (Free)**.

---
![alt text](image-1.png)
## 1. Project Vision & Core Objective

In an apparel manufacturing floor, unmonitored sewing machine breakdowns cause line bottlenecks, missed production targets, and wasted operator hours. **AF-BMMS** replaces manual radio/paper breakdown reporting with a unified digital workflow:

1. **Instant Breakdown Capture**: Operators and supervisors report machine breakdowns with auto-populated machine metadata, priority levels, duplicate-ticket protection, and optional compressed photo evidence.
2. **Intelligent Mechanic Dispatch**: A configurable suitability scoring engine ranks eligible mechanics by **Technical Skill Match (40%)**, **Live Availability (25%)**, **Module/Location Proximity (20%)**, and **Current Workload (15%)**—never assigning unavailable or inactive mechanics.
3. **End-to-End Repair Accountability**: Mechanics advance jobs across 9 tracked stages (`Assigned` → `Machine Operational`), log diagnosis, repair actions, and parts used, while supervisors verify completion before machines return to service.
4. **Accurate Downtime & MTTR Telemetry**: All downtime, response, arrival, waiting-for-parts, and Mean Time To Repair (MTTR) metrics are computed strictly from real recorded timestamps.
5. **Bilingual & Responsive**: Full **English** and **Sinhala (`සිංහල`)** support across navigation, forms, validations, notifications, and dashboards, optimized for desktop control rooms, tablets, and mobile devices.

---

## 2. Technology Stack & Free-Tier Architecture

| Layer | Technology | Free-Tier Design Choice |
| :--- | :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts | System/Sinhala font stack (zero external font fetch issues); responsive mobile-first shell |
| **Authentication** | Firebase Authentication (Email/Password) + HTTP-only Server Session Cookies | No public administrator registration; 1-day / 14-day (Remember Me) cryptographic cookies |
| **Database** | Cloud Firestore + Firestore Security Rules + Composite Indexes | `.select(...)` field projections & `limit(1)` debounced listeners to stay well within Spark 50k reads/day |
| **Trusted Backend** | Next.js Node.js Route Handlers + Firebase Admin SDK | Replaces Firebase Cloud Functions (which require Blaze plan) on Vercel Free serverless runtime |
| **Hosting** | Vercel Free (Hobby) + Firebase Spark Plan | Optional breakdown photographs are compressed client-side (`<= 300KB`) so Blaze Storage is not required |

---

## 3. Role-Based Access Control (RBAC)

All permissions are enforced **both** in server-side Route Handlers / Server Components (`requireServerSession`, `verifyRequestSession`) and in `firestore.rules`:

| Role | Key Responsibilities & Access |
| :--- | :--- |
| **Super Admin** (`super_admin`) | Full system access; provision/edit/deactivate staff accounts, configure RBAC permissions, manage modules/lines/machines/mechanics/spare parts, assign/reassign mechanics, configure system settings, view reports & audit logs. |
| **Maintenance Manager** (`maintenance_manager`) | Manage mechanics, technical skills, and availability; monitor breakdowns; assign/reassign mechanics; approve spare parts requests; monitor repair performance and reports. |
| **Supervisor** (`supervisor`) | Report breakdowns; monitor assigned production modules; view machines & hierarchy; approve/manually assign mechanics; verify completed repairs; view module reports. |
| **Operator** (`operator`) | Report machine breakdowns (with duplicate active ticket protection), attach optional photos, and track breakdown status. |
| **Mechanic** (`mechanic`) | View personal workbench & assigned jobs; accept/reject assignments; update 9-stage repair progress; log diagnosis, actions & parts; request spare parts; update own availability. |

---

## 4. Core Functional Modules

### A. Factory Hierarchy & Asset Management
- **Expandable Factory Structure**: `JK Garment → Production Module → Production Line → Machine` (`/modules`).
- **Machine Registry** (`/machines`): Machine ID, Machine Number, configurable Machine Type (`Single Needle Lockstitch`, `Overlock`, `Flatlock`, `Coverstitch`, `Other`, plus custom types in `/settings`), Brand, Model, Serial Number, Module, Line, Status (`Operational`, `Breakdown`, `Under Maintenance`, `Inactive`), Installation Date, Archive/Restore, and per-machine Breakdown & Audit History.

### B. Mechanic Management & Technical Skills (`/mechanics`)
- Manage Mechanic ID, Employee Number, Contact details, Assigned Modules, Employment Status, Current Workload, and Availability (`Available`, `Busy`, `On Break`, `Off Duty`, `Inactive`).
- Configurable **Technical Skills Catalog** and per-skill proficiencies (`Beginner`, `Intermediate`, `Advanced`, `Expert`).
- Optional one-click portal login provisioning when registered by Super Admin.

### C. Breakdown Reporting (`/breakdowns`)
- Auto-generated unique reference numbers (`BRK-YYYYMMDD-XXXXXX`).
- Cascading `Module → Line → Machine` dropdowns with auto-populated **Machine Type**.
- Categories: `Mechanical`, `Electrical`, `Needle Problem`, `Thread Problem`, `Motor Problem`, `Belt Problem`, `Other`.
- Priorities: `Low`, `Medium`, `High`, `Critical`.
- Automatically sets machine status to `Breakdown`, logs initial `repair_logs` entry, prevents duplicate active tickets on the same machine, and notifies management & module supervisors.

### D. Smart Mechanic Assignment Engine (`/assignments`)
Evaluates all mechanics using administrator-configurable weights (default total = 100%):
- **Technical Skill Match (40%)**: Matches `machineType` and `problemCategory` specialty skills weighted by proficiency (`Beginner` to `Expert`).
- **Availability (25%)**: Strictly excludes `Inactive`, `Off Duty`, `Busy`, and `On Break` mechanics from assignment eligibility.
- **Location / Module Proximity (20%)**: Estimates proximity from administrator-configured module locations and mechanic module assignments (no fabricated GPS).
- **Current Workload (15%)**: Favors mechanics with fewer active jobs.

Supports **Automatic**, **Supervisor Approval**, and **Manual** modes (`/settings`), mechanic **Accept / Reject** (with automatic fallback evaluation), **Reassignment**, acceptance deadlines, and **Timeout Escalation** (`/api/assignments/escalate`).

### E. 9-Stage Repair Tracking & Downtime Monitoring (`/repairs`)
Tracks every status transition with `updatedBy`, `timestamp`, `previousStatus`, `newStatus`, and `remarks`:
```text
Assigned → Accepted → On The Way → Arrived → Repairing → Waiting For Spare Parts → Repair Completed → Supervisor Verification → Machine Operational
```
Calculates live and historical timings strictly from real timestamps:
- **Total Downtime** = `Machine Operational Time − Breakdown Reported Time` (with live **Ongoing Duration** for open tickets)
- **Assignment Response Time**, **Mechanic Acceptance Time**, **Mechanic Arrival Time**, **Repair Duration**, **Waiting-for-Parts Duration**, and **MTTR**

### F. Spare Parts, Notifications, Reports & Audit Logs
- **Spare Parts (`/spare-parts`)**: Inventory tracking, low-stock alerts (`stock <= minStockLevel`), restock/adjustments, chronological stock movements, and mechanic part requests with atomic approval stock deduction.
- **Notifications (`/notifications` & Header Bell)**: Real-time unread badge, mark single/all read, and overdue breakdown scanner.
- **Reports & Analytics (`/reports` & `/dashboard`)**: Live Recharts visualizations (`AreaChart`, `BarChart`) and CSV-exportable Daily, Weekly, Monthly, Module-wise, Machine-wise, Mechanic Performance, Repair Duration, and Spare Parts Usage reports.
- **Audit Logs (`/audit-logs`)**: Server-recorded immutable trail of authentication, user provisioning, asset edits, breakdowns, assignments, repairs, spare parts, and settings changes with CSV export.

---

## 5. Cloud Firestore Collections

The system uses 14 structured Firestore collections defined in `src/types/firestore.ts`:

`users` · `roles` · `modules` · `production_lines` · `machines` · `mechanics` · `breakdowns` · `assignments` · `repair_logs` · `spare_parts` · `spare_parts_requests` · `notifications` · `audit_logs` · `system_settings`

---

## 6. Folder Structure

```text
├── .env.example                        # Client & Server environment template
├── firebase.json                       # Firestore rules & indexes deployment config
├── firestore.rules                     # Server-enforced RBAC & zero public registration rules
├── firestore.indexes.json              # Composite Firestore indexes
├── next.config.ts                      # Security headers & Next.js configuration
├── scripts/
│   ├── create-super-admin.ts           # Secure CLI Super Admin & RBAC/settings seeder
│   └── verify-system.ts                # Automated functional, i18n parity & secret isolation tests
└── src/
    ├── middleware.ts                   # Edge redirect guard for protected routes
    ├── app/
    │   ├── (auth)/                     # /login, /forgot-password
    │   ├── (dashboard)/                # Protected pages: /dashboard, /breakdowns, /machines, /modules,
    │   │                               # /mechanics, /assignments, /repairs, /spare-parts,
    │   │                               # /notifications, /reports, /users, /settings, /audit-logs
    │   └── api/                        # Trusted Node.js API Route Handlers (Auth, CRUD, Scoring, Reports)
    ├── components/                     # Modular UI components (auth, layout, dashboard, analytics, domain UIs)
    ├── contexts/                       # AuthContext, LanguageContext (EN/SI), ThemeContext (Light/Dark)
    ├── i18n/                           # Centralized English (en.ts) & Sinhala (si.ts) dictionaries
    ├── lib/
    │   ├── assignments/                # Smart scoring engine, dispatch/escalation service, notifications
    │   ├── constants/                  # Roles, permissions, navigation, machine/mechanic/breakdown metadata
    │   ├── firebase/                   # Client SDK, server-only Admin SDK, session auth, error mapper
    │   ├── repairs/                    # Timestamp-based downtime & MTTR calculator
    │   ├── reports/                    # Analytics aggregator & CSV exporter
    │   └── repositories/               # Shared server-side Firestore repositories
    └── types/                          # Strict TypeScript models
```

---

## 7. Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Create environment file**:
   Copy `.env.example` to `.env.local` and configure:
   - `NEXT_PUBLIC_FIREBASE_*` from **Firebase Console → Project Settings → Your Apps (Web)**
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` from **Project Settings → Service Accounts → Generate new private key**
3. **Enable Firebase Services (Spark Plan)**:
   - **Authentication → Sign-in method → Email/Password**
   - **Firestore Database** (Production mode)
4. **Deploy Firestore rules & indexes**:
   ```bash
   firebase deploy --only firestore
   ```
5. **Provision the initial Super Admin account**:
   Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in `.env.local`, then run:
   ```bash
   npm run setup:super-admin
   ```
   Remove `SUPER_ADMIN_PASSWORD` from `.env.local` and delete any local `servicekey.json` file once verified.
6. **Start development server**:
   ```bash
   npm run dev
   ```

---

## 8. Verification & Testing

```bash
npm run test:verify   # Validates RBAC, scoring engine, downtime math, analytics, EN/SI parity & secret isolation
npm run typecheck     # Strict TypeScript check (tsc --noEmit)
npm run lint          # ESLint check
npm run build         # Production Next.js build
```

---

## 9. Vercel Free + Firebase Spark Deployment Guide

1. **Pre-Deployment Cleanup**:
   - Confirm `.env.local` and `servicekey.json` are excluded (`.gitignore` & `.vercelignore` already ignore them).
   - Confirm `SUPER_ADMIN_PASSWORD` is cleared from `.env.local`.
2. **Deploy Firestore Rules & Indexes**:
   ```bash
   firebase deploy --only firestore
   ```
3. **Deploy to Vercel (Hobby / Free Tier)**:
   - Push to GitHub/GitLab/Bitbucket and import the repository in Vercel.
   - Add all environment variables from `.env.example` in **Vercel → Project Settings → Environment Variables** (excluding `SUPER_ADMIN_PASSWORD`; keep `\n` in `FIREBASE_PRIVATE_KEY`).
4. **Authorize Domain in Firebase Auth**:
   - In **Firebase Console → Authentication → Settings → Authorized domains**, add your `*.vercel.app` (and any custom) domain.
5. **Verify Live Deployment**:
   - Visit `https://<your-domain>/api/health` to confirm `"clientConfigured": true` and `"adminConfigured": true`, then sign in at `/login`.
