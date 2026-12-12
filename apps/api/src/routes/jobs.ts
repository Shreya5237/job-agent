import { Router } from 'express';
import { z } from 'zod';
import {
  canonicalizeJobUrl,
  ManualJobImportSchema,
  normalizeTextKey,
  type JobRecord,
  type JobWorkMode,
  type PortalId,
} from '@job-agent/shared';
import { computeDescriptionHash, sha256Hex } from '@job-agent/shared/server';
import { ingestNormalizedJob, markExpiredJobs } from '@job-agent/workers';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';

export interface JobRow {
  id: string;
  user_id: string;
  portal_name: PortalId;
  portal_job_id: string;
  canonical_url: string;
  url_hash: string;
  title: string;
  normalized_title: string;
  company_name: string;
  normalized_company: string;
  location: string;
  work_mode: JobWorkMode;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  salary_raw: string;
  experience_min_years: number | null;
  experience_max_years: number | null;
  mandatory_qualifications: string[];
  preferred_skills: string[];
  required_skills: string[];
  description_raw: string;
  description_hash: string;
  posted_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  discovered_at: string;
  last_checked_at: string;
  created_at: string;
  updated_at: string;
}

export function mapJobRow(row: JobRow): JobRecord {
  return {
    id: row.id,
    userId: row.user_id,
    portalName: row.portal_name,
    portalJobId: row.portal_job_id,
    canonicalUrl: row.canonical_url,
    urlHash: row.url_hash,
    title: row.title,
    normalizedTitle: row.normalized_title,
    companyName: row.company_name,
    normalizedCompany: row.normalized_company,
    location: row.location,
    workMode: row.work_mode,
    salaryMin: row.salary_min === null ? null : Number(row.salary_min),
    salaryMax: row.salary_max === null ? null : Number(row.salary_max),
    salaryCurrency: row.salary_currency,
    salaryRaw: row.salary_raw,
    experienceMinYears:
      row.experience_min_years === null ? null : Number(row.experience_min_years),
    experienceMaxYears:
      row.experience_max_years === null ? null : Number(row.experience_max_years),
    mandatoryQualifications: row.mandatory_qualifications ?? [],
    preferredSkills: row.preferred_skills ?? [],
    requiredSkills: row.required_skills ?? [],
    descriptionRaw: row.description_raw,
    descriptionHash: row.description_hash,
    postedAt: row.posted_at,
    expiresAt: row.expires_at,
    isActive: row.is_active,
    discoveredAt: row.discovered_at,
    lastCheckedAt: row.last_checked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createJobsRouter(): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const portalFilter = typeof req.query.portal === 'string' ? req.query.portal : '';
      const activeOnly = req.query.activeOnly === 'true';

      let query = supabase
        .from('jobs')
        .select('*')
        .eq('user_id', user.id)
        .order('discovered_at', { ascending: false });

      if (portalFilter) {
        query = query.eq('portal_name', portalFilter);
      }
      if (activeOnly) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) {
        throw new HttpError(500, 'JOBS_FETCH_FAILED', error.message);
      }

      res.json({ jobs: ((data ?? []) as JobRow[]).map(mapJobRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/manual-import', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const input = ManualJobImportSchema.parse(req.body);

      const canonicalUrl = canonicalizeJobUrl(input.canonicalUrl);
      const urlHash = sha256Hex(canonicalUrl);
      const portalJobId = input.portalJobId ?? `manual-${urlHash.slice(0, 16)}`;

      const result = await ingestNormalizedJob(supabase, user.id, {
        portalName: input.portalName,
        portalJobId,
        canonicalUrl,
        urlHash,
        title: input.title,
        normalizedTitle: normalizeTextKey(input.title),
        companyName: input.companyName,
        normalizedCompany: normalizeTextKey(input.companyName),
        location: input.location,
        workMode: input.workMode,
        salaryRaw: input.salaryRaw,
        salaryMin: input.salaryMin,
        salaryMax: input.salaryMax,
        experienceMinYears: input.experienceMinYears,
        experienceMaxYears: input.experienceMaxYears,
        descriptionRaw: input.descriptionRaw,
        descriptionHash: computeDescriptionHash(input.descriptionRaw),
        postedAt: input.postedAt ?? null,
        expiresAt: input.expiresAt ?? null,
      });

      const { data: row, error: fetchError } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', result.jobId)
        .eq('user_id', user.id)
        .single();

      if (fetchError || !row) {
        throw new HttpError(500, 'JOB_FETCH_FAILED', fetchError?.message ?? 'Job not found.');
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: result.status === 'inserted' ? 'job.manual_imported' : 'job.duplicate_detected',
        resourceType: 'job',
        resourceId: result.jobId,
        metadata: {
          portalName: input.portalName,
          duplicateReason: result.duplicateReason,
        },
      });

      res.status(result.status === 'inserted' ? 201 : 200).json({
        status: result.status,
        duplicateReason: result.duplicateReason,
        job: mapJobRow(row as JobRow),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/extension-import', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const BatchSchema = z.object({
        jobs: z.array(ManualJobImportSchema).min(1).max(25),
      });
      const { jobs: items } = BatchSchema.parse(req.body);

      let insertedCount = 0;
      let duplicateCount = 0;
      const importedJobs: JobRecord[] = [];

      for (const input of items) {
        const canonicalUrl = canonicalizeJobUrl(input.canonicalUrl);
        const urlHash = sha256Hex(canonicalUrl);
        const portalJobId = input.portalJobId ?? `ext-${urlHash.slice(0, 16)}`;

        const result = await ingestNormalizedJob(supabase, user.id, {
          portalName: input.portalName,
          portalJobId,
          canonicalUrl,
          urlHash,
          title: input.title,
          normalizedTitle: normalizeTextKey(input.title),
          companyName: input.companyName,
          normalizedCompany: normalizeTextKey(input.companyName),
          location: input.location,
          workMode: input.workMode,
          salaryRaw: input.salaryRaw,
          salaryMin: input.salaryMin,
          salaryMax: input.salaryMax,
          experienceMinYears: input.experienceMinYears,
          experienceMaxYears: input.experienceMaxYears,
          descriptionRaw: input.descriptionRaw,
          descriptionHash: computeDescriptionHash(input.descriptionRaw),
          postedAt: input.postedAt ?? null,
          expiresAt: input.expiresAt ?? null,
        });

        if (result.status === 'inserted') insertedCount++;
        else duplicateCount++;

        const { data: row } = await supabase
          .from('jobs')
          .select('*')
          .eq('id', result.jobId)
          .eq('user_id', user.id)
          .single();

        if (row) importedJobs.push(mapJobRow(row as JobRow));
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'job.extension_batch_imported',
        resourceType: 'job',
        metadata: { total: items.length, insertedCount, duplicateCount },
      });

      res.status(200).json({
        insertedCount,
        duplicateCount,
        jobs: importedJobs,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/status', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const isActive = Boolean(req.body?.isActive);

      const { data, error } = await supabase
        .from('jobs')
        .update({ is_active: isActive })
        .eq('id', req.params.id)
        .eq('user_id', user.id)
        .select('*')
        .maybeSingle();

      if (error) throw new HttpError(500, 'JOB_UPDATE_FAILED', error.message);
      if (!data) throw new HttpError(404, 'JOB_NOT_FOUND', 'Job not found.');

      res.json({ job: mapJobRow(data as JobRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/expire-stale', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const expiredCount = await markExpiredJobs(supabase, user.id);
      res.json({ expiredCount });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
