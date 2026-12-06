import type {
  EmploymentStatus,
  MechanicAvailability,
  SkillProficiency,
} from "@/types/firestore";

export const DEFAULT_TECHNICAL_SKILLS: string[] = [
  "Single Needle Lockstitch",
  "Overlock",
  "Flatlock",
  "Coverstitch",
  "Electrical & Motor",
  "Needle & Hook Timing",
  "Thread Tension & Feed",
  "Belt & Drive System",
];

export const MECHANIC_AVAILABILITY_META: Record<
  MechanicAvailability,
  {
    labelKey: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  available: {
    labelKey: "mechanics.availabilityStatuses.available",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  busy: {
    labelKey: "mechanics.availabilityStatuses.busy",
    badgeClass:
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  on_break: {
    labelKey: "mechanics.availabilityStatuses.on_break",
    badgeClass:
      "bg-blue-500/10 text-blue-700 border-blue-500/25 dark:bg-blue-500/15 dark:text-blue-300",
    dotClass: "bg-blue-500",
  },
  off_duty: {
    labelKey: "mechanics.availabilityStatuses.off_duty",
    badgeClass:
      "bg-slate-500/10 text-slate-700 border-slate-500/25 dark:bg-slate-500/20 dark:text-slate-300",
    dotClass: "bg-slate-400",
  },
  inactive: {
    labelKey: "mechanics.availabilityStatuses.inactive",
    badgeClass:
      "bg-red-500/10 text-red-700 border-red-500/25 dark:bg-red-500/15 dark:text-red-300",
    dotClass: "bg-red-500",
  },
};

export const SKILL_PROFICIENCY_META: Record<
  SkillProficiency,
  {
    labelKey: string;
    score: number;
    badgeClass: string;
  }
> = {
  beginner: {
    labelKey: "mechanics.proficiencies.beginner",
    score: 1,
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  intermediate: {
    labelKey: "mechanics.proficiencies.intermediate",
    score: 2,
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
  },
  advanced: {
    labelKey: "mechanics.proficiencies.advanced",
    score: 3,
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
  },
  expert: {
    labelKey: "mechanics.proficiencies.expert",
    score: 4,
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  },
};

export const EMPLOYMENT_STATUS_META: Record<
  EmploymentStatus,
  { labelKey: string }
> = {
  active: { labelKey: "mechanics.employmentStatuses.active" },
  on_leave: { labelKey: "mechanics.employmentStatuses.on_leave" },
  inactive: { labelKey: "mechanics.employmentStatuses.inactive" },
};

export function isValidMechanicAvailability(
  value: unknown
): value is MechanicAvailability {
  return (
    value === "available" ||
    value === "busy" ||
    value === "on_break" ||
    value === "off_duty" ||
    value === "inactive"
  );
}

export function isValidSkillProficiency(
  value: unknown
): value is SkillProficiency {
  return (
    value === "beginner" ||
    value === "intermediate" ||
    value === "advanced" ||
    value === "expert"
  );
}

export function isValidEmploymentStatus(
  value: unknown
): value is EmploymentStatus {
  return value === "active" || value === "on_leave" || value === "inactive";
}

export function normalizeMechanicSkills(
  raw: unknown
): Array<{ skill: string; proficiency: SkillProficiency }> {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: Array<{ skill: string; proficiency: SkillProficiency }> = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as { skill?: unknown; proficiency?: unknown };
    const skillName =
      typeof rec.skill === "string" ? rec.skill.trim().slice(0, 80) : "";
    if (!skillName || seen.has(skillName.toLowerCase())) continue;
    seen.add(skillName.toLowerCase());
    result.push({
      skill: skillName,
      proficiency: isValidSkillProficiency(rec.proficiency)
        ? rec.proficiency
        : "intermediate",
    });
  }

  return result;
}

export function computeOverallProficiency(
  skills: Array<{ skill: string; proficiency: SkillProficiency }>,
  fallback: SkillProficiency = "intermediate"
): SkillProficiency {
  if (skills.length === 0) return fallback;
  const total = skills.reduce(
    (sum, item) => sum + SKILL_PROFICIENCY_META[item.proficiency].score,
    0
  );
  const avg = total / skills.length;
  if (avg >= 3.5) return "expert";
  if (avg >= 2.5) return "advanced";
  if (avg >= 1.5) return "intermediate";
  return "beginner";
}
