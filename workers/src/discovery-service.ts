import type { SupabaseClient } from '@supabase/supabase-js';
import type { DiscoveredJobPayload } from '@job-agent/integrations-base';
import {
  canonicalizeJobUrl,
  computeDescriptionSimilarity,
  normalizeTextKey,
  type JobWorkMode,
} from '@job-agent/shared';
import { computeDescriptionHash, sha256Hex } from '@job-agent/shared/server';

export interface NormalizedJobInput {
  portalName: DiscoveredJobPayload['portalId'];
  portalJobId: string;
  canonicalUrl: string;
  urlHash: string;
  title: string;
  normalizedTitle: string;
  companyName: string;
  normalizedCompany: string;
  location: string;
  workMode?: JobWorkMode;
  salaryRaw?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  experienceMinYears?: number | null;
  experienceMaxYears?: number | null;
  mandatoryQualifications?: string[];
  preferredSkills?: string[];
  requiredSkills?: string[];
  descriptionRaw: string;
  descriptionHash: string;
  postedAt?: string | null;
  expiresAt?: string | null;
}

export function normalizeDiscoveredJob(payload: DiscoveredJobPayload): NormalizedJobInput {
  const canonicalUrl = canonicalizeJobUrl(payload.canonicalUrl);
  return {
    portalName: payload.portalId,
    portalJobId: payload.portalJobId.trim(),
    canonicalUrl,
    urlHash: sha256Hex(canonicalUrl),
    title: payload.title.trim(),
    normalizedTitle: normalizeTextKey(payload.title),
    companyName: payload.companyName.trim(),
    normalizedCompany: normalizeTextKey(payload.companyName),
    location: payload.location.trim(),
    descriptionRaw: payload.descriptionRaw.trim(),
    descriptionHash: computeDescriptionHash(payload.descriptionRaw),
    postedAt: payload.postedAt ?? null,
  };
}

export interface DeduplicationResult {
  isDuplicate: boolean;
  reason: 'portal_job_id' | 'url_hash' | 'description_hash' | 'company_title_location_similarity' | null;
  existingJobId: string | null;
}

export interface ExistingJobCandidate {
  id: string;
  portal_name: string;
  portal_job_id: string;
  url_hash: string;
  normalized_company: string;
  normalized_title: string;
  location: string;
  description_hash: string;
  description_raw: string;
}

/**
 * Checks multi-signal job duplicates:
 * 1. (portal_name, portal_job_id)
 * 2. canonical url_hash
 * 3. exact description_hash
 * 4. normalized company + title + location + description similarity >= 0.85
 */
export function detectDuplicateJob(
  candidate: NormalizedJobInput,
  existingJobs: ExistingJobCandidate[]
): DeduplicationResult {
  for (const existing of existingJobs) {
    if (
      existing.portal_name === candidate.portalName &&
      existing.portal_job_id === candidate.portalJobId
    ) {
      return { isDuplicate: true, reason: 'portal_job_id', existingJobId: existing.id };
    }
    if (existing.url_hash === candidate.urlHash) {
      return { isDuplicate: true, reason: 'url_hash', existingJobId: existing.id };
    }
    if (existing.description_hash === candidate.descriptionHash) {
      return { isDuplicate: true, reason: 'description_hash', existingJobId: existing.id };
    }
    const sameCompany = existing.normalized_company === candidate.normalizedCompany;
    const sameTitle = existing.normalized_title === candidate.normalizedTitle;
    const sameLocation =
      normalizeTextKey(existing.location) === normalizeTextKey(candidate.location) ||
      !existing.location ||
      !candidate.location;

    if (sameCompany && sameTitle && sameLocation) {
      const sim = computeDescriptionSimilarity(existing.description_raw, candidate.descriptionRaw);
      if (sim >= 0.85) {
        return {
          isDuplicate: true,
          reason: 'company_title_location_similarity',
          existingJobId: existing.id,
        };
      }
    }
  }

  return { isDuplicate: false, reason: null, existingJobId: null };
}

export async function ingestNormalizedJob(
  supabase: SupabaseClient,
  userId: string,
  job: NormalizedJobInput
): Promise<{ status: 'inserted' | 'duplicate'; jobId: string; duplicateReason: string | null }> {
  const { data: existingRows, error: fetchError } = await supabase
    .from('jobs')
    .select(
      'id, portal_name, portal_job_id, url_hash, normalized_company, normalized_title, location, description_hash, description_raw'
    )
    .eq('user_id', userId);

  if (fetchError) {
    throw new Error(`Failed to query existing jobs for deduplication: ${fetchError.message}`);
  }

  const dup = detectDuplicateJob(job, (existingRows ?? []) as ExistingJobCandidate[]);
  if (dup.isDuplicate && dup.existingJobId) {
    await supabase
      .from('jobs')
      .update({ last_checked_at: new Date().toISOString() })
      .eq('id', dup.existingJobId)
      .eq('user_id', userId);

    return {
      status: 'duplicate',
      jobId: dup.existingJobId,
      duplicateReason: dup.reason,
    };
  }

  const { data: inserted, error: insertError } = await supabase
    .from('jobs')
    .insert({
      user_id: userId,
      portal_name: job.portalName,
      portal_job_id: job.portalJobId,
      canonical_url: job.canonicalUrl,
      url_hash: job.urlHash,
      title: job.title,
      normalized_title: job.normalizedTitle,
      company_name: job.companyName,
      normalized_company: job.normalizedCompany,
      location: job.location,
      work_mode: job.workMode ?? 'unknown',
      salary_min: job.salaryMin ?? null,
      salary_max: job.salaryMax ?? null,
      salary_raw: job.salaryRaw ?? '',
      experience_min_years: job.experienceMinYears ?? null,
      experience_max_years: job.experienceMaxYears ?? null,
      mandatory_qualifications: job.mandatoryQualifications ?? [],
      preferred_skills: job.preferredSkills ?? [],
      required_skills: job.requiredSkills ?? [],
      description_raw: job.descriptionRaw,
      description_hash: job.descriptionHash,
      posted_at: job.postedAt ?? null,
      expires_at: job.expiresAt ?? null,
      is_active: true,
    })
    .select('id')
    .single();

  if (insertError || !inserted) {
    throw new Error(`Failed to insert normalized job: ${insertError?.message ?? 'Unknown error'}`);
  }

  return {
    status: 'inserted',
    jobId: inserted.id as string,
    duplicateReason: null,
  };
}

export async function markExpiredJobs(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('jobs')
    .update({ is_active: false })
    .eq('user_id', userId)
    .eq('is_active', true)
    .lt('expires_at', nowIso)
    .select('id');

  if (error) {
    throw new Error(`Failed to mark expired jobs: ${error.message}`);
  }
  return (data ?? []).length;
}
