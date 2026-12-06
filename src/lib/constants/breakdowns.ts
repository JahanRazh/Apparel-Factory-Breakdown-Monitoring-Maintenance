import type {
  AssignmentStatus,
  BreakdownPriority,
  BreakdownStatus,
  ProblemCategory,
} from "@/types/firestore";

export const PROBLEM_CATEGORY_META: Record<
  ProblemCategory,
  { labelKey: string; relatedSkills: string[] }
> = {
  mechanical: {
    labelKey: "breakdowns.categories.mechanical",
    relatedSkills: ["Needle & Hook Timing", "Belt & Drive System"],
  },
  electrical: {
    labelKey: "breakdowns.categories.electrical",
    relatedSkills: ["Electrical & Motor"],
  },
  needle_problem: {
    labelKey: "breakdowns.categories.needle_problem",
    relatedSkills: ["Needle & Hook Timing"],
  },
  thread_problem: {
    labelKey: "breakdowns.categories.thread_problem",
    relatedSkills: ["Thread Tension & Feed"],
  },
  motor_problem: {
    labelKey: "breakdowns.categories.motor_problem",
    relatedSkills: ["Electrical & Motor"],
  },
  belt_problem: {
    labelKey: "breakdowns.categories.belt_problem",
    relatedSkills: ["Belt & Drive System"],
  },
  other: {
    labelKey: "breakdowns.categories.other",
    relatedSkills: [],
  },
};

export const BREAKDOWN_PRIORITY_META: Record<
  BreakdownPriority,
  { labelKey: string; badgeClass: string }
> = {
  low: {
    labelKey: "breakdowns.priorities.low",
    badgeClass:
      "bg-slate-500/10 text-slate-700 border-slate-500/25 dark:bg-slate-500/20 dark:text-slate-300",
  },
  medium: {
    labelKey: "breakdowns.priorities.medium",
    badgeClass:
      "bg-blue-500/10 text-blue-700 border-blue-500/25 dark:bg-blue-500/15 dark:text-blue-300",
  },
  high: {
    labelKey: "breakdowns.priorities.high",
    badgeClass:
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300",
  },
  critical: {
    labelKey: "breakdowns.priorities.critical",
    badgeClass:
      "bg-red-500/10 text-red-700 border-red-500/25 dark:bg-red-500/15 dark:text-red-300",
  },
};

export const BREAKDOWN_STATUS_META: Record<
  BreakdownStatus,
  { labelKey: string; badgeClass: string }
> = {
  reported: {
    labelKey: "breakdowns.statuses.reported",
    badgeClass:
      "bg-red-500/10 text-red-700 border-red-500/25 dark:bg-red-500/15 dark:text-red-300",
  },
  assigned: {
    labelKey: "breakdowns.statuses.assigned",
    badgeClass:
      "bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  accepted: {
    labelKey: "breakdowns.statuses.accepted",
    badgeClass:
      "bg-blue-500/10 text-blue-700 border-blue-500/25 dark:bg-blue-500/15 dark:text-blue-300",
  },
  on_the_way: {
    labelKey: "breakdowns.statuses.on_the_way",
    badgeClass:
      "bg-cyan-500/10 text-cyan-700 border-cyan-500/25 dark:bg-cyan-500/15 dark:text-cyan-300",
  },
  arrived: {
    labelKey: "breakdowns.statuses.arrived",
    badgeClass:
      "bg-teal-500/10 text-teal-700 border-teal-500/25 dark:bg-teal-500/15 dark:text-teal-300",
  },
  repairing: {
    labelKey: "breakdowns.statuses.repairing",
    badgeClass:
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300",
  },
  waiting_for_spare_parts: {
    labelKey: "breakdowns.statuses.waiting_for_spare_parts",
    badgeClass:
      "bg-orange-500/10 text-orange-700 border-orange-500/25 dark:bg-orange-500/15 dark:text-orange-300",
  },
  repair_completed: {
    labelKey: "breakdowns.statuses.repair_completed",
    badgeClass:
      "bg-lime-500/10 text-lime-700 border-lime-500/25 dark:bg-lime-500/15 dark:text-lime-300",
  },
  supervisor_verification: {
    labelKey: "breakdowns.statuses.supervisor_verification",
    badgeClass:
      "bg-purple-500/10 text-purple-700 border-purple-500/25 dark:bg-purple-500/15 dark:text-purple-300",
  },
  machine_operational: {
    labelKey: "breakdowns.statuses.machine_operational",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
};

export const ASSIGNMENT_STATUS_META: Record<
  AssignmentStatus,
  { labelKey: string; badgeClass: string }
> = {
  pending_approval: {
    labelKey: "assignments.statuses.pending_approval",
    badgeClass:
      "bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300",
  },
  assigned: {
    labelKey: "assignments.statuses.assigned",
    badgeClass:
      "bg-indigo-500/10 text-indigo-700 border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  accepted: {
    labelKey: "assignments.statuses.accepted",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  rejected: {
    labelKey: "assignments.statuses.rejected",
    badgeClass:
      "bg-red-500/10 text-red-700 border-red-500/25 dark:bg-red-500/15 dark:text-red-300",
  },
  timed_out: {
    labelKey: "assignments.statuses.timed_out",
    badgeClass:
      "bg-orange-500/10 text-orange-700 border-orange-500/25 dark:bg-orange-500/15 dark:text-orange-300",
  },
  reassigned: {
    labelKey: "assignments.statuses.reassigned",
    badgeClass:
      "bg-slate-500/10 text-slate-700 border-slate-500/25 dark:bg-slate-500/20 dark:text-slate-300",
  },
  completed: {
    labelKey: "assignments.statuses.completed",
    badgeClass:
      "bg-teal-500/10 text-teal-700 border-teal-500/25 dark:bg-teal-500/15 dark:text-teal-300",
  },
};

export function isValidProblemCategory(value: unknown): value is ProblemCategory {
  return (
    value === "mechanical" ||
    value === "electrical" ||
    value === "needle_problem" ||
    value === "thread_problem" ||
    value === "motor_problem" ||
    value === "belt_problem" ||
    value === "other"
  );
}

export function isValidBreakdownPriority(
  value: unknown
): value is BreakdownPriority {
  return (
    value === "low" ||
    value === "medium" ||
    value === "high" ||
    value === "critical"
  );
}
