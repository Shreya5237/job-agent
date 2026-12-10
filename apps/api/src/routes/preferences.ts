import { Router } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  JobPreferencesUpdateSchema,
  type EmploymentType,
  type InternshipOrFulltime,
  type JobPreferences,
  type StartupOrEstablished,
  type WorkMode,
} from '@job-agent/shared';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';

export interface PreferencesRow {
  id: string;
  user_id: string;
  target_roles: string[];
  target_industries: string[];
  preferred_companies: string[];
  preferred_locations: string[];
  work_modes: WorkMode[];
  min_salary_inr: number | null;
  expected_salary_inr: number | null;
  max_experience_years: number | null;
  employment_types: EmploymentType[];
  internship_or_fulltime: InternshipOrFulltime;
  notice_period_days: number;
  company_sizes: string[];
  startup_or_established: StartupOrEstablished;
  auto_apply_min_score: number;
  approval_min_score: number;
  manual_review_min_score: number;
  daily_auto_apply_limit: number;
  created_at: string;
  updated_at: string;
}

export function mapPreferencesRow(row: PreferencesRow): JobPreferences {
  return {
    id: row.id,
    userId: row.user_id,
    targetRoles: row.target_roles ?? [],
    targetIndustries: row.target_industries ?? [],
    preferredCompanies: row.preferred_companies ?? [],
    preferredLocations: row.preferred_locations ?? [],
    workModes: row.work_modes ?? ['remote', 'hybrid', 'onsite'],
    minSalaryInr: row.min_salary_inr === null ? null : Number(row.min_salary_inr),
    expectedSalaryInr: row.expected_salary_inr === null ? null : Number(row.expected_salary_inr),
    maxExperienceYears:
      row.max_experience_years === null ? null : Number(row.max_experience_years),
    employmentTypes: row.employment_types ?? ['full_time'],
    internshipOrFulltime: row.internship_or_fulltime ?? 'full_time',
    noticePeriodDays: Number(row.notice_period_days ?? 0),
    companySizes: row.company_sizes ?? [],
    startupOrEstablished: row.startup_or_established ?? 'any',
    autoApplyMinScore: Number(row.auto_apply_min_score ?? 90),
    approvalMinScore: Number(row.approval_min_score ?? 80),
    manualReviewMinScore: Number(row.manual_review_min_score ?? 70),
    dailyAutoApplyLimit: Number(row.daily_auto_apply_limit ?? 10),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function ensureUserPreferences(
  supabase: SupabaseClient,
  userId: string
): Promise<PreferencesRow> {
  const { data: existing, error: fetchError } = await supabase
    .from('job_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchError) {
    throw new HttpError(500, 'PREFERENCES_FETCH_FAILED', fetchError.message);
  }

  if (existing) {
    return existing as PreferencesRow;
  }

  const { data: created, error: createError } = await supabase
    .from('job_preferences')
    .insert({ user_id: userId })
    .select('*')
    .single();

  if (createError || !created) {
    throw new HttpError(
      500,
      'PREFERENCES_CREATE_FAILED',
      createError?.message ?? 'Failed to initialize job preferences.'
    );
  }

  return created as PreferencesRow;
}

export function createPreferencesRouter(): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const row = await ensureUserPreferences(supabase, user.id);
      res.json({ preferences: mapPreferencesRow(row) });
    } catch (err) {
      next(err);
    }
  });

  router.put('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const payload = JobPreferencesUpdateSchema.parse(req.body);

      await ensureUserPreferences(supabase, user.id);

      const { data: updated, error } = await supabase
        .from('job_preferences')
        .update({
          target_roles: payload.targetRoles,
          target_industries: payload.targetIndustries,
          preferred_companies: payload.preferredCompanies,
          preferred_locations: payload.preferredLocations,
          work_modes: payload.workModes,
          min_salary_inr: payload.minSalaryInr,
          expected_salary_inr: payload.expectedSalaryInr,
          max_experience_years: payload.maxExperienceYears,
          employment_types: payload.employmentTypes,
          internship_or_fulltime: payload.internshipOrFulltime,
          notice_period_days: payload.noticePeriodDays,
          company_sizes: payload.companySizes,
          startup_or_established: payload.startupOrEstablished,
          auto_apply_min_score: payload.autoApplyMinScore,
          approval_min_score: payload.approvalMinScore,
          manual_review_min_score: payload.manualReviewMinScore,
          daily_auto_apply_limit: payload.dailyAutoApplyLimit,
        })
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (error || !updated) {
        throw new HttpError(
          500,
          'PREFERENCES_UPDATE_FAILED',
          error?.message ?? 'Failed to update job preferences.'
        );
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'preferences.updated',
        resourceType: 'job_preferences',
        resourceId: updated.id,
        metadata: { targetRolesCount: payload.targetRoles.length },
      });

      res.json({ preferences: mapPreferencesRow(updated as PreferencesRow) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
