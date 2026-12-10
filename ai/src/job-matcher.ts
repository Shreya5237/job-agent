import {
  normalizeSkillName,
  type CandidateProfile,
  type CandidateSkill,
  type JobPreferences,
  type JobRecord,
} from '@job-agent/shared';

export type MatchDecisionTier =
  | 'auto_eligible'
  | 'approval_required'
  | 'manual_review'
  | 'skip';

export interface JobMatchEvaluation {
  overallScore: number;
  skillsScore: number;
  experienceScore: number;
  roleScore: number;
  educationScore: number;
  locationScore: number;
  salaryScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  learningOnlyMatches: string[];
  mandatoryRequirementsMet: boolean;
  recommendationReasons: string[];
  rejectionReasons: string[];
  evidence: Record<string, unknown>;
  decisionTier: MatchDecisionTier;
}

const WEIGHTS = {
  skills: 0.35,
  experience: 0.2,
  role: 0.2,
  education: 0.1,
  location: 0.1,
  salary: 0.05,
} as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function estimateCandidateYears(profile: CandidateProfile): number {
  // Conservative estimate: 1 yr per work role (or parsed dates if numeric), 0.5 yr per internship
  const workCount = profile.workExperience.length;
  const internCount = profile.internshipExperience.length;
  return Math.round((workCount * 1 + internCount * 0.5) * 10) / 10;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s+#]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

/**
 * Deterministic, evidence-backed weighted job compatibility scorer.
 * Never lets an LLM invent scores without verified profile evidence.
 */
export function evaluateJobMatch(params: {
  profile: CandidateProfile;
  skills: CandidateSkill[];
  preferences: JobPreferences;
  job: JobRecord;
  portalAutoSubmitPermitted?: boolean;
}): JobMatchEvaluation {
  const { profile, skills, preferences, job, portalAutoSubmitPermitted = false } = params;

  const recommendationReasons: string[] = [];
  const rejectionReasons: string[] = [];

  // 1. Technical Skills (35%) - strictly distinguish known/professional vs learning/theoretical
  const verifiedSkills = skills.filter(
    (s) => s.proficiencyTier === 'professional' || s.proficiencyTier === 'known'
  );
  const learningSkills = skills.filter(
    (s) => s.proficiencyTier === 'learning' || s.proficiencyTier === 'theoretical'
  );

  const verifiedMap = new Map(verifiedSkills.map((s) => [normalizeSkillName(s.name), s]));
  const learningMap = new Map(learningSkills.map((s) => [normalizeSkillName(s.name), s]));

  const targetSkillNames = Array.from(
    new Set([...job.requiredSkills, ...job.preferredSkills].map((s) => s.trim()).filter(Boolean))
  );

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  const learningOnlyMatches: string[] = [];

  let skillsScore = 70; // Baseline if job lists no explicit skill tags
  if (targetSkillNames.length > 0) {
    let weightedHits = 0;
    for (const req of targetSkillNames) {
      const norm = normalizeSkillName(req);
      if (verifiedMap.has(norm)) {
        matchedSkills.push(req);
        weightedHits += 1;
      } else if (learningMap.has(norm)) {
        learningOnlyMatches.push(req);
        missingSkills.push(req);
        // Learning/theoretical skills do NOT count as verified skill experience (0.25 awareness only)
        weightedHits += 0.25;
      } else {
        missingSkills.push(req);
      }
    }
    skillsScore = Math.min(100, (weightedHits / targetSkillNames.length) * 100);
  } else {
    // Fallback token overlap with job description
    const descTokens = tokenize(job.descriptionRaw);
    for (const skill of verifiedSkills) {
      if (descTokens.has(normalizeSkillName(skill.name))) {
        matchedSkills.push(skill.name);
      }
    }
    skillsScore = matchedSkills.length > 0 ? Math.min(100, 50 + matchedSkills.length * 12.5) : 40;
  }

  if (matchedSkills.length > 0) {
    recommendationReasons.push(`Verified skills match: ${matchedSkills.join(', ')}`);
  }
  if (missingSkills.length > 0) {
    rejectionReasons.push(`Missing or unverified skills: ${missingSkills.join(', ')}`);
  }
  if (learningOnlyMatches.length > 0) {
    rejectionReasons.push(
      `Skills currently learning/theoretical (not counted as experience): ${learningOnlyMatches.join(', ')}`
    );
  }

  // 2. Experience Compatibility (20%)
  const candidateYears = estimateCandidateYears(profile);
  let experienceScore = 80;
  let experienceHardFail = false;

  if (job.experienceMinYears !== null) {
    if (candidateYears >= job.experienceMinYears) {
      experienceScore = 100;
      recommendationReasons.push(
        `Meets minimum experience (${candidateYears} yrs vs ${job.experienceMinYears} yrs required)`
      );
    } else {
      const gap = job.experienceMinYears - candidateYears;
      experienceScore = Math.max(0, 100 - gap * 35);
      if (gap > 1.5) {
        experienceHardFail = true;
        rejectionReasons.push(
          `Minimum experience gap exceeds 1.5 years (has ~${candidateYears} yrs, requires ${job.experienceMinYears} yrs)`
        );
      } else {
        rejectionReasons.push(
          `Slightly below minimum experience (has ~${candidateYears} yrs, prefers ${job.experienceMinYears} yrs)`
        );
      }
    }
  }
  if (
    preferences.maxExperienceYears !== null &&
    job.experienceMinYears !== null &&
    job.experienceMinYears > preferences.maxExperienceYears
  ) {
    experienceScore = Math.min(experienceScore, 30);
    rejectionReasons.push(
      `Job minimum experience (${job.experienceMinYears} yrs) exceeds preference cap (${preferences.maxExperienceYears} yrs)`
    );
  }

  // 3. Role Relevance (20%)
  let roleScore = 60;
  if (preferences.targetRoles.length > 0) {
    const titleTokens = tokenize(job.title);
    let bestRoleOverlap = 0;
    let matchedRole = '';
    for (const role of preferences.targetRoles) {
      const roleTokens = tokenize(role);
      if (roleTokens.size === 0) continue;
      let hits = 0;
      for (const t of roleTokens) {
        if (titleTokens.has(t)) hits++;
      }
      const ratio = hits / roleTokens.size;
      if (ratio > bestRoleOverlap) {
        bestRoleOverlap = ratio;
        matchedRole = role;
      }
    }
    roleScore = Math.round(bestRoleOverlap * 100);
    if (bestRoleOverlap >= 0.5) {
      recommendationReasons.push(`Strong title match with target role "${matchedRole}"`);
    } else {
      rejectionReasons.push(`Role title "${job.title}" has low overlap with configured target roles`);
    }
  }

  // 4. Education Compatibility (10%)
  let educationScore = profile.education.length > 0 ? 90 : 40;
  let educationHardFail = false;
  if (job.mandatoryQualifications.length > 0 && profile.education.length === 0) {
    educationScore = 20;
    educationHardFail = true;
    rejectionReasons.push('Job lists mandatory qualifications but candidate education is empty');
  } else if (profile.education.length > 0) {
    educationScore = 100;
  }

  // 5. Location & Work Mode (10%)
  let locationScore = 70;
  const workModeOk =
    job.workMode === 'unknown' || preferences.workModes.includes(job.workMode);
  const locationMatch =
    job.workMode === 'remote' ||
    preferences.preferredLocations.length === 0 ||
    preferences.preferredLocations.some((loc) =>
      job.location.toLowerCase().includes(loc.toLowerCase())
    );

  if (workModeOk && locationMatch) {
    locationScore = 100;
    recommendationReasons.push(`Location/work mode compatible (${job.location || job.workMode})`);
  } else if (!workModeOk) {
    locationScore = 20;
    rejectionReasons.push(`Work mode "${job.workMode}" is outside preferred work modes`);
  } else {
    locationScore = 40;
    rejectionReasons.push(`Location "${job.location}" does not match preferred locations`);
  }

  // 6. Salary Compatibility (5%)
  let salaryScore = 80;
  if (
    preferences.minSalaryInr !== null &&
    job.salaryMax !== null &&
    job.salaryMax < preferences.minSalaryInr
  ) {
    salaryScore = 10;
    rejectionReasons.push(
      `Maximum offered salary (${job.salaryMax}) is below minimum preference (${preferences.minSalaryInr})`
    );
  } else if (
    preferences.expectedSalaryInr !== null &&
    job.salaryMax !== null &&
    job.salaryMax >= preferences.expectedSalaryInr
  ) {
    salaryScore = 100;
  }

  const overallScore = round2(
    skillsScore * WEIGHTS.skills +
      experienceScore * WEIGHTS.experience +
      roleScore * WEIGHTS.role +
      educationScore * WEIGHTS.education +
      locationScore * WEIGHTS.location +
      salaryScore * WEIGHTS.salary
  );

  const mandatoryRequirementsMet =
    job.isActive && !experienceHardFail && !educationHardFail && matchedSkills.length > 0;

  let decisionTier: MatchDecisionTier;
  if (!job.isActive) {
    decisionTier = 'skip';
    rejectionReasons.push('Job posting is marked inactive/expired');
  } else if (!mandatoryRequirementsMet) {
    decisionTier = overallScore >= preferences.manualReviewMinScore ? 'manual_review' : 'skip';
  } else if (overallScore >= preferences.autoApplyMinScore) {
    decisionTier = portalAutoSubmitPermitted ? 'auto_eligible' : 'approval_required';
    if (!portalAutoSubmitPermitted) {
      recommendationReasons.push(
        'Score qualifies for auto-apply, routed to Approval Center due to portal manual-handoff policy'
      );
    }
  } else if (overallScore >= preferences.approvalMinScore) {
    decisionTier = 'approval_required';
  } else if (overallScore >= preferences.manualReviewMinScore) {
    decisionTier = 'manual_review';
  } else {
    decisionTier = 'skip';
  }

  return {
    overallScore,
    skillsScore: round2(skillsScore),
    experienceScore: round2(experienceScore),
    roleScore: round2(roleScore),
    educationScore: round2(educationScore),
    locationScore: round2(locationScore),
    salaryScore: round2(salaryScore),
    matchedSkills,
    missingSkills,
    learningOnlyMatches,
    mandatoryRequirementsMet,
    recommendationReasons,
    rejectionReasons,
    evidence: {
      candidateEstimatedYears: candidateYears,
      verifiedSkillsCount: verifiedSkills.length,
      targetSkillNamesCount: targetSkillNames.length,
      portalAutoSubmitPermitted,
    },
    decisionTier,
  };
}
