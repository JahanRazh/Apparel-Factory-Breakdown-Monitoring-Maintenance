import { PROBLEM_CATEGORY_META } from "@/lib/constants/breakdowns";
import { SKILL_PROFICIENCY_META } from "@/lib/constants/mechanics";
import type {
  AssignmentScoreBreakdown,
  BreakdownDocument,
  MechanicDocument,
  ProductionModuleDocument,
  SkillProficiency,
} from "@/types/firestore";

export interface AssignmentWeights {
  skillMatch: number;
  availability: number;
  proximity: number;
  workload: number;
}

export interface MechanicRecommendation {
  mechanic: MechanicDocument;
  eligible: boolean;
  ineligibleReason: string | null;
  suitabilityScore: number;
  scoreBreakdown: AssignmentScoreBreakdown;
}

const PROFICIENCY_PERCENT: Record<SkillProficiency, number> = {
  beginner: 40,
  intermediate: 65,
  advanced: 85,
  expert: 100,
};

function normalizeLocationTokens(location: string): string[] {
  return location
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

function computeSkillScore(
  mechanic: MechanicDocument,
  breakdown: Pick<BreakdownDocument, "machineType" | "problemCategory">
): { score: number; matchedSkills: string[] } {
  const skills = mechanic.skills || [];
  if (skills.length === 0) {
    return { score: 10, matchedSkills: [] };
  }

  const targetType = breakdown.machineType.trim().toLowerCase();
  const categorySkills =
    PROBLEM_CATEGORY_META[breakdown.problemCategory]?.relatedSkills || [];
  const categoryLower = categorySkills.map((s) => s.toLowerCase());

  let machineScore = 0;
  let categoryScore = 0;
  const matchedSkills: string[] = [];

  for (const item of skills) {
    const skillLower = item.skill.trim().toLowerCase();
    const pct = PROFICIENCY_PERCENT[item.proficiency] ?? 50;

    if (
      skillLower === targetType ||
      skillLower.includes(targetType) ||
      targetType.includes(skillLower)
    ) {
      if (pct > machineScore) machineScore = pct;
      matchedSkills.push(`${item.skill} (${item.proficiency})`);
    } else if (
      categoryLower.some(
        (cat) => skillLower.includes(cat) || cat.includes(skillLower)
      )
    ) {
      if (pct > categoryScore) categoryScore = pct;
      matchedSkills.push(`${item.skill} (${item.proficiency})`);
    }
  }

  if (machineScore > 0 && categoryScore > 0) {
    return {
      score: Math.min(100, Math.round(machineScore * 0.7 + categoryScore * 0.3 + 5)),
      matchedSkills,
    };
  }
  if (machineScore > 0) {
    return { score: machineScore, matchedSkills };
  }
  if (categoryScore > 0) {
    return { score: Math.round(categoryScore * 0.8), matchedSkills };
  }

  // Mechanic has general skills, weighted lightly by overall proficiency
  const overallWeight =
    (SKILL_PROFICIENCY_META[mechanic.skillProficiency]?.score || 2) * 8;
  return { score: overallWeight, matchedSkills: [] };
}

function computeProximityScore(
  mechanic: MechanicDocument,
  targetModuleId: string,
  modulesMap: Map<string, ProductionModuleDocument>
): { score: number; reason: string } {
  const assignedIds = mechanic.assignedModuleIds || [];
  if (assignedIds.includes(targetModuleId)) {
    return { score: 100, reason: "Assigned directly to target module" };
  }

  const targetModule = modulesMap.get(targetModuleId);
  const targetLocation = (targetModule?.location || "").trim().toLowerCase();

  if (targetLocation && assignedIds.length > 0) {
    const targetTokens = normalizeLocationTokens(targetLocation);
    let bestShared = 0;
    let sameExactLocation = false;

    for (const modId of assignedIds) {
      const modLoc = (modulesMap.get(modId)?.location || "")
        .trim()
        .toLowerCase();
      if (!modLoc) continue;
      if (modLoc === targetLocation) {
        sameExactLocation = true;
        break;
      }
      const modTokens = normalizeLocationTokens(modLoc);
      const sharedCount = targetTokens.filter((t) =>
        modTokens.includes(t)
      ).length;
      if (sharedCount > bestShared) bestShared = sharedCount;
    }

    if (sameExactLocation) {
      return { score: 75, reason: "Nearby module (same floor/wing)" };
    }
    if (bestShared > 0) {
      return { score: 55, reason: "Adjacent area proximity" };
    }
  }

  return { score: 25, reason: "Assigned to different factory area" };
}

function computeWorkloadScore(currentWorkload: number): number {
  if (currentWorkload <= 0) return 100;
  if (currentWorkload === 1) return 65;
  if (currentWorkload === 2) return 35;
  return 10;
}

export function rankMechanicsForBreakdown(params: {
  breakdown: Pick<BreakdownDocument, "moduleId" | "machineType" | "problemCategory">;
  mechanics: MechanicDocument[];
  modules: ProductionModuleDocument[];
  weights?: AssignmentWeights;
  excludeMechanicIds?: string[];
}): MechanicRecommendation[] {
  const {
    breakdown,
    mechanics,
    modules,
    weights = {
      skillMatch: 40,
      availability: 25,
      proximity: 20,
      workload: 15,
    },
    excludeMechanicIds = [],
  } = params;

  const modulesMap = new Map<string, ProductionModuleDocument>();
  for (const mod of modules) modulesMap.set(mod.id, mod);

  const totalWeight =
    weights.skillMatch +
      weights.availability +
      weights.proximity +
      weights.workload || 100;

  const excludedSet = new Set(excludeMechanicIds);

  const recommendations: MechanicRecommendation[] = mechanics.map((mech) => {
    const { score: skillScore, matchedSkills } = computeSkillScore(
      mech,
      breakdown
    );
    const { score: proximityScore, reason: proximityReason } =
      computeProximityScore(mech, breakdown.moduleId, modulesMap);
    const workloadScore = computeWorkloadScore(mech.currentWorkload || 0);

    let eligible = true;
    let ineligibleReason: string | null = null;
    let availabilityScore = 100;

    if (mech.employmentStatus !== "active" || mech.availability === "inactive") {
      eligible = false;
      ineligibleReason = "Inactive mechanic";
      availabilityScore = 0;
    } else if (mech.availability === "off_duty") {
      eligible = false;
      ineligibleReason = "Off Duty";
      availabilityScore = 0;
    } else if (mech.availability === "busy") {
      eligible = false;
      ineligibleReason = "Currently Busy";
      availabilityScore = 20;
    } else if (mech.availability === "on_break") {
      eligible = false;
      ineligibleReason = "On Break";
      availabilityScore = 35;
    }

    if (eligible && excludedSet.has(mech.id)) {
      eligible = false;
      ineligibleReason = "Previously rejected / timed out";
    }

    const weighted =
      (skillScore * weights.skillMatch +
        availabilityScore * weights.availability +
        proximityScore * weights.proximity +
        workloadScore * weights.workload) /
      totalWeight;

    const totalScore = Math.round(weighted * 10) / 10;

    const scoreBreakdown: AssignmentScoreBreakdown = {
      totalScore,
      skillScore,
      availabilityScore,
      proximityScore,
      workloadScore,
      matchedSkills,
      proximityReason,
    };

    return {
      mechanic: mech,
      eligible,
      ineligibleReason,
      suitabilityScore: totalScore,
      scoreBreakdown,
    };
  });

  // Sort eligible mechanics first by highest suitability score, then ineligible
  recommendations.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.suitabilityScore - a.suitabilityScore;
  });

  return recommendations;
}
