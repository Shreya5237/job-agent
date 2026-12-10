import { Router } from 'express';
import { evaluateJobMatch, extractJobRequirements } from '@job-agent/ai';
import { getPortalConnector } from '@job-agent/integrations';
import type { AppDependencies } from '../types/deps.js';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';
import {
  mapProfileRow,
  mapSkillRow,
  type ProfileRow,
  type SkillRow,
} from '../services/mappers.js';
import { mapJobRow, type JobRow } from './jobs.js';
import { ensureUserPreferences, mapPreferencesRow } from './preferences.js';
import { ensureUserProfile } from './profile.js';

export function createMatchesRouter(deps: AppDependencies): Router {
  const router = Router();
  const extractJobFn = deps.extractJob ?? ((desc: string) => extractJobRequirements(desc));

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const [matchesRes, jobsRes, appsRes] = await Promise.all([
        supabase
          .from('job_matches')
          .select('*')
          .eq('user_id', user.id)
          .order('overall_score', { ascending: false }),
        supabase.from('jobs').select('*').eq('user_id', user.id),
        supabase.from('applications').select('id, job_id, status').eq('user_id', user.id),
      ]);

      if (matchesRes.error) throw new HttpError(500, 'MATCHES_FETCH_FAILED', matchesRes.error.message);
      if (jobsRes.error) throw new HttpError(500, 'JOBS_FETCH_FAILED', jobsRes.error.message);
      if (appsRes.error) throw new HttpError(500, 'APPS_FETCH_FAILED', appsRes.error.message);

      const jobsMap = new Map(((jobsRes.data ?? []) as JobRow[]).map((j) => [j.id, mapJobRow(j)]));
      const appsMap = new Map(
        (appsRes.data ?? []).map((a) => [a.job_id as string, { id: a.id, status: a.status }])
      );

      const matches = (matchesRes.data ?? []).map((m) => ({
        ...m,
        job: jobsMap.get(m.job_id as string) ?? null,
        application: appsMap.get(m.job_id as string) ?? null,
      }));

      res.json({ matches });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:jobId/evaluate', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const jobId = req.params.jobId;

      const { data: jobRow, error: jobErr } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (jobErr) throw new HttpError(500, 'JOB_FETCH_FAILED', jobErr.message);
      if (!jobRow) throw new HttpError(404, 'JOB_NOT_FOUND', 'Job not found.');

      let typedJob = mapJobRow(jobRow as JobRow);

      // Extract structured JD requirements via AI if skill arrays are empty
      if (typedJob.requiredSkills.length === 0 && typedJob.preferredSkills.length === 0) {
        try {
          const extracted = await extractJobFn(typedJob.descriptionRaw);
          const { data: updatedJob } = await supabase
            .from('jobs')
            .update({
              mandatory_qualifications: extracted.mandatoryQualifications,
              required_skills: extracted.requiredSkills,
              preferred_skills: extracted.preferredSkills,
              experience_min_years: extracted.experienceMinYears ?? typedJob.experienceMinYears,
              experience_max_years: extracted.experienceMaxYears ?? typedJob.experienceMaxYears,
              work_mode:
                typedJob.workMode === 'unknown' ? extracted.workMode : typedJob.workMode,
              salary_min: typedJob.salaryMin ?? extracted.salaryMinInr,
              salary_max: typedJob.salaryMax ?? extracted.salaryMaxInr,
            })
            .eq('id', jobId)
            .eq('user_id', user.id)
            .select('*')
            .single();

          if (updatedJob) {
            typedJob = mapJobRow(updatedJob as JobRow);
          }
        } catch {
          // Graceful fallback: evaluateMatch still scores using raw JD token overlap
        }
      }

      const [profileRow, skillsRes, prefsRow] = await Promise.all([
        ensureUserProfile(supabase, user.id, user.email),
        supabase.from('skills').select('*').eq('user_id', user.id),
        ensureUserPreferences(supabase, user.id),
      ]);

      if (skillsRes.error) {
        throw new HttpError(500, 'SKILLS_FETCH_FAILED', skillsRes.error.message);
      }

      const connector = getPortalConnector(typedJob.portalName);
      const evaluation = evaluateJobMatch({
        profile: mapProfileRow(profileRow as ProfileRow),
        skills: ((skillsRes.data ?? []) as SkillRow[]).map(mapSkillRow),
        preferences: mapPreferencesRow(prefsRow),
        job: typedJob,
        portalAutoSubmitPermitted: connector.policy.submissionMode !== 'manual_handoff',
      });

      const { data: savedMatch, error: saveErr } = await supabase
        .from('job_matches')
        .upsert(
          {
            user_id: user.id,
            job_id: typedJob.id,
            profile_id: profileRow.id,
            overall_score: evaluation.overallScore,
            skills_score: evaluation.skillsScore,
            experience_score: evaluation.experienceScore,
            role_score: evaluation.roleScore,
            education_score: evaluation.educationScore,
            location_score: evaluation.locationScore,
            salary_score: evaluation.salaryScore,
            matched_skills: evaluation.matchedSkills,
            missing_skills: evaluation.missingSkills,
            mandatory_requirements_met: evaluation.mandatoryRequirementsMet,
            recommendation_reasons: evaluation.recommendationReasons,
            rejection_reasons: evaluation.rejectionReasons,
            evidence: evaluation.evidence,
            decision_tier: evaluation.decisionTier,
            evaluated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,job_id' }
        )
        .select('*')
        .single();

      if (saveErr || !savedMatch) {
        throw new HttpError(500, 'MATCH_SAVE_FAILED', saveErr?.message ?? 'Failed to save match.');
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'job.matched',
        resourceType: 'job_match',
        resourceId: savedMatch.id,
        metadata: {
          jobId: typedJob.id,
          overallScore: evaluation.overallScore,
          decisionTier: evaluation.decisionTier,
        },
      });

      res.json({ match: savedMatch, evaluation });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
