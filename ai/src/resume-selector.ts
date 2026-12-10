import type { JobRecord, ResumeRecord } from '@job-agent/shared';

export interface ResumeSelectionResult {
  selectedResume: ResumeRecord;
  reason: string;
  overlapScore: number;
}

export function selectBestResume(
  resumes: ResumeRecord[],
  job: Pick<JobRecord, 'title' | 'requiredSkills' | 'preferredSkills' | 'descriptionRaw'>
): ResumeSelectionResult {
  if (resumes.length === 0) {
    throw new Error('No resumes uploaded. Upload at least one resume before preparing an application.');
  }

  const jobKeywords = new Set(
    [job.title, ...job.requiredSkills, ...job.preferredSkills]
      .join(' ')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );

  let best = resumes[0]!;
  let bestScore = -1;
  let bestOverlap = 0;

  for (const resume of resumes) {
    const resumeCorpus = `${resume.versionName} ${resume.targetCategory} ${resume.extractedText}`.toLowerCase();
    let hits = 0;
    for (const kw of jobKeywords) {
      if (resumeCorpus.includes(kw)) hits++;
    }

    const overlapScore = jobKeywords.size > 0 ? hits / jobKeywords.size : 0;
    const categoryBonus = job.title.toLowerCase().includes(resume.targetCategory.toLowerCase())
      ? 0.15
      : 0;
    const primaryBonus = resume.isPrimary ? 0.05 : 0;
    const total = overlapScore + categoryBonus + primaryBonus;

    if (total > bestScore) {
      bestScore = total;
      best = resume;
      bestOverlap = Math.round(overlapScore * 100);
    }
  }

  return {
    selectedResume: best,
    reason: `Selected "${best.versionName}" (${best.targetCategory}) with ${bestOverlap}% keyword alignment.`,
    overlapScore: bestOverlap,
  };
}
