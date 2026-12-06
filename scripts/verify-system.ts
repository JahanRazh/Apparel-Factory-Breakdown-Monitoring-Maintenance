/**
 * Automated Verification Suite for JK GARMENT - AF-BMMS
 * Tests core engines, RBAC validators, i18n key parity, and client/server security boundaries.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { rankMechanicsForBreakdown } from "../src/lib/assignments/scoring";
import { calculateBreakdownDowntime } from "../src/lib/repairs/downtime";
import { buildFactoryAnalytics } from "../src/lib/reports/analytics";
import { isValidUserRole } from "../src/lib/constants/roles";
import { isValidMachineStatus } from "../src/lib/constants/machines";
import {
  computeOverallProficiency,
  normalizeMechanicSkills,
} from "../src/lib/constants/mechanics";
import {
  isValidBreakdownPriority,
  isValidProblemCategory,
} from "../src/lib/constants/breakdowns";
import { en } from "../src/i18n/en";
import { si } from "../src/i18n/si";
import type {
  BreakdownDocument,
  MechanicDocument,
  ProductionModuleDocument,
} from "../src/types/firestore";

function collectLeafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, nextKey));
    } else {
      keys.push(nextKey);
    }
  }
  return keys;
}

function listFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

console.log("1. Testing RBAC, Machine, Mechanic, and Breakdown validators...");
assert.equal(isValidUserRole("super_admin"), true);
assert.equal(isValidUserRole("maintenance_manager"), true);
assert.equal(isValidUserRole("supervisor"), true);
assert.equal(isValidUserRole("operator"), true);
assert.equal(isValidUserRole("mechanic"), true);
assert.equal(isValidUserRole("guest"), false);

assert.equal(isValidMachineStatus("operational"), true);
assert.equal(isValidMachineStatus("breakdown"), true);
assert.equal(isValidMachineStatus("under_maintenance"), true);
assert.equal(isValidMachineStatus("inactive"), true);
assert.equal(isValidMachineStatus("broken"), false);

assert.equal(isValidProblemCategory("needle_problem"), true);
assert.equal(isValidProblemCategory("unknown"), false);
assert.equal(isValidBreakdownPriority("critical"), true);
assert.equal(isValidBreakdownPriority("urgent"), false);

const normalizedSkills = normalizeMechanicSkills([
  { skill: "Overlock", proficiency: "expert" },
  { skill: "overlock", proficiency: "beginner" }, // duplicate ignored
  { skill: "Electrical & Motor", proficiency: "advanced" },
]);
assert.equal(normalizedSkills.length, 2);
assert.equal(computeOverallProficiency(normalizedSkills), "expert");

console.log("2. Testing Smart Mechanic Assignment Engine...");
const modules: ProductionModuleDocument[] = [
  {
    id: "m1",
    code: "MOD-A",
    name: "Sewing A",
    location: "Floor 1 East",
    description: "",
    supervisorIds: [],
    isActive: true,
    createdAt: "",
    updatedAt: "",
  },
  {
    id: "m2",
    code: "MOD-B",
    name: "Sewing B",
    location: "Floor 2 West",
    description: "",
    supervisorIds: [],
    isActive: true,
    createdAt: "",
    updatedAt: "",
  },
];

const mechanics: MechanicDocument[] = [
  {
    id: "mechB",
    mechanicCode: "M-002",
    fullName: "Mechanic B",
    employeeNumber: "E2",
    email: "",
    contactNumber: "",
    skills: [{ skill: "Overlock", proficiency: "expert" }],
    skillProficiency: "expert",
    assignedModuleIds: ["m2"],
    availability: "busy",
    currentWorkload: 2,
    employmentStatus: "active",
    createdAt: "",
    updatedAt: "",
  },
  {
    id: "mechC",
    mechanicCode: "M-003",
    fullName: "Mechanic C",
    employeeNumber: "E3",
    email: "",
    contactNumber: "",
    skills: [{ skill: "Overlock", proficiency: "expert" }],
    skillProficiency: "expert",
    assignedModuleIds: ["m1"],
    availability: "inactive",
    currentWorkload: 0,
    employmentStatus: "inactive",
    createdAt: "",
    updatedAt: "",
  },
  {
    id: "mechA",
    mechanicCode: "M-001",
    fullName: "Mechanic A",
    employeeNumber: "E1",
    email: "",
    contactNumber: "",
    skills: [{ skill: "Overlock", proficiency: "expert" }],
    skillProficiency: "expert",
    assignedModuleIds: ["m1"],
    availability: "available",
    currentWorkload: 0,
    employmentStatus: "active",
    createdAt: "",
    updatedAt: "",
  },
];

const ranked = rankMechanicsForBreakdown({
  breakdown: {
    moduleId: "m1",
    machineType: "Overlock",
    problemCategory: "mechanical",
  },
  mechanics,
  modules,
});
assert.equal(ranked[0].mechanic.id, "mechA");
assert.equal(ranked[0].eligible, true);
assert.equal(ranked[0].suitabilityScore, 100);
assert.equal(ranked[1].eligible, false);
assert.equal(ranked[2].eligible, false);

const rankedAfterReject = rankMechanicsForBreakdown({
  breakdown: {
    moduleId: "m1",
    machineType: "Overlock",
    problemCategory: "mechanical",
  },
  mechanics,
  modules,
  excludeMechanicIds: ["mechA"],
});
assert.equal(rankedAfterReject.some((r) => r.eligible), false);

console.log("3. Testing Downtime Monitoring Engine...");
const closedBreakdown: BreakdownDocument = {
  id: "b1",
  referenceNumber: "BRK-20261206-0001",
  moduleId: "m1",
  moduleName: "MOD-A — Sewing A",
  lineId: "l1",
  lineName: "LINE-01",
  machineId: "mc1",
  machineCode: "JKM-0001",
  machineNumber: "SN-101",
  machineType: "Overlock",
  problemCategory: "mechanical",
  problemDescription: "Looper timing off",
  priority: "high",
  reportedBy: "u1",
  reportedByName: "Operator 1",
  reportedByRole: "operator",
  reportedAt: "2026-12-06T08:00:00.000Z",
  assignedAt: "2026-12-06T08:05:00.000Z",
  acceptedAt: "2026-12-06T08:08:00.000Z",
  arrivedAt: "2026-12-06T08:12:00.000Z",
  repairStartedAt: "2026-12-06T08:15:00.000Z",
  waitingPartsTotalMinutes: 10,
  repairCompletedAt: "2026-12-06T08:45:00.000Z",
  operationalAt: "2026-12-06T08:50:00.000Z",
  assignedMechanicId: "mechA",
  status: "machine_operational",
  createdAt: "2026-12-06T08:00:00.000Z",
  updatedAt: "2026-12-06T08:50:00.000Z",
};

const dtClosed = calculateBreakdownDowntime(closedBreakdown);
assert.equal(dtClosed.assignmentResponseMinutes, 5);
assert.equal(dtClosed.mechanicAcceptanceMinutes, 3);
assert.equal(dtClosed.mechanicArrivalMinutes, 4);
assert.equal(dtClosed.repairDurationMinutes, 30);
assert.equal(dtClosed.waitingForPartsMinutes, 10);
assert.equal(dtClosed.totalDowntimeMinutes, 50);
assert.equal(dtClosed.ongoingDurationMinutes, null);

const openWaitingBreakdown: BreakdownDocument = {
  ...closedBreakdown,
  id: "b2",
  status: "waiting_for_spare_parts",
  waitingPartsStartedAt: "2026-12-06T08:20:00.000Z",
  waitingPartsTotalMinutes: 5,
  operationalAt: null,
};
const dtOpen = calculateBreakdownDowntime(
  openWaitingBreakdown,
  Date.parse("2026-12-06T08:30:00.000Z")
);
assert.equal(dtOpen.totalDowntimeMinutes, null);
assert.equal(dtOpen.ongoingDurationMinutes, 30);
assert.equal(dtOpen.waitingForPartsMinutes, 15);

console.log("4. Testing Reports & Analytics Engine...");
const analytics = buildFactoryAnalytics({
  breakdowns: [closedBreakdown],
  mechanics,
});
assert.equal(analytics.dailyTrends.length, 1);
assert.equal(analytics.moduleDowntime[0].totalDowntimeMinutes, 50);
assert.equal(analytics.machineFrequency[0].breakdownCount, 1);
assert.equal(
  analytics.mechanicPerformance.find((m) => m.mechanicId === "mechA")
    ?.completedRepairs,
  1
);

console.log("5. Testing English & Sinhala i18n key parity...");
const enKeys = new Set(collectLeafKeys(en as unknown as Record<string, unknown>));
const siKeys = new Set(collectLeafKeys(si as unknown as Record<string, unknown>));
for (const k of enKeys) {
  assert.equal(siKeys.has(k), true, `Missing Sinhala translation key: ${k}`);
}
for (const k of siKeys) {
  assert.equal(enKeys.has(k), true, `Extra Sinhala translation key: ${k}`);
}

console.log("6. Auditing Client Components for zero Admin SDK / secret imports...");
const srcFiles = listFilesRecursive(path.join(process.cwd(), "src"));
for (const filePath of srcFiles) {
  const content = fs.readFileSync(filePath, "utf8");
  const isClient =
    content.startsWith('"use client"') || content.startsWith("'use client'");
  if (isClient) {
    assert.equal(
      /firebase-admin|FIREBASE_PRIVATE_KEY|FIREBASE_CLIENT_EMAIL|FIREBASE_SERVICE_ACCOUNT_KEY/.test(
        content
      ),
      false,
      `Security violation: server secret/admin import in client file ${filePath}`
    );
  }
}

console.log("ALL AUTOMATED VERIFICATION CHECKS PASSED!");
