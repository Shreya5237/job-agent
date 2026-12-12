import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { generateApplicationContent, selectBestResume } from '@job-agent/ai';
import {
  canTransitionApplicationStatus,
  evaluateSubmissionEligibility,
  type ApplicationStatus,
} from '@job-agent/automation';
import type { AppDependencies } from '../types/deps.js';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';
import {
  mapProfileRow,
  mapResumeRow,
  mapSkillRow,
  type ProfileRow,
  type ResumeRow,
  type SkillRow,
} from '../services/mappers.js';
import { mapJobRow, type JobRow } from './jobs.js';
import { ensureUserPreferences, mapPreferencesRow } from './preferences.js';
import { ensureUserProfile } from './profile.js';

const PrepareApplicationSchema = z.object({
  jobId: z.string().min(1),
  questions: z.array(z.string().trim().min(1)).max(30).default([]),
  reuseIfExists: z.boolean().optional().default(false),
});

const DecisionSchema = z.object({
  action: z.enum(['approve', 'reject', 'edit', 'complete_manual']),
  editedAnswers: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
        confidence: z.enum(['verified', 'needs_user_input']).default('verified'),
        sourceEvidence: z.string().default('User edited'),
      })
    )
    .optional(),
  editedResumeId: z.string().optional(),
  editedCoverLetter: z.string().max(15000).optional(),
  confirmationId: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).default(''),
});

const OutcomeUpdateSchema = z.object({
  status: z.enum(['under_review', 'interview', 'rejected', 'offered', 'withdrawn']),
  notes: z.string().trim().max(1000).optional(),
});

export function createApplicationsRouter(deps: AppDependencies): Router {
  const router = Router();
  const prepareAppFn =
    deps.prepareApplication ??
    ((params: Parameters<typeof generateApplicationContent>[0]) =>
      generateApplicationContent(params));

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const [appsRes, jobsRes, approvalsRes, resumesRes] = await Promise.all([
        supabase
          .from('applications')
          .select('*')
          .eq('user_id', user.id)
          .order('updated_at', { ascending: false }),
        supabase.from('jobs').select('*').eq('user_id', user.id),
        supabase.from('approvals').select('*').eq('user_id', user.id),
        supabase.from('resumes').select('id, version_name, target_category').eq('user_id', user.id),
      ]);

      if (appsRes.error) throw new HttpError(500, 'APPS_FETCH_FAILED', appsRes.error.message);
      if (jobsRes.error) throw new HttpError(500, 'JOBS_FETCH_FAILED', jobsRes.error.message);
      if (approvalsRes.error) {
        throw new HttpError(500, 'APPROVALS_FETCH_FAILED', approvalsRes.error.message);
      }
      if (resumesRes.error) {
        throw new HttpError(500, 'RESUMES_FETCH_FAILED', resumesRes.error.message);
      }

      const jobsMap = new Map(((jobsRes.data ?? []) as JobRow[]).map((j) => [j.id, mapJobRow(j)]));
      const approvalsMap = new Map(
        (approvalsRes.data ?? []).map((a) => [a.application_id as string, a])
      );
      const resumesMap = new Map((resumesRes.data ?? []).map((r) => [r.id as string, r]));

      const applications = (appsRes.data ?? []).map((app) => ({
        ...app,
        job: jobsMap.get(app.job_id as string) ?? null,
        approval: approvalsMap.get(app.id as string) ?? null,
        resume: app.resume_id ? resumesMap.get(app.resume_id as string) ?? null : null,
      }));

      res.json({ applications });
    } catch (err) {
      next(err);
    }
  });

  router.get('/copilot-context', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const [profileRow, prefsRow, skillsRes, resumesRes] = await Promise.all([
        ensureUserProfile(supabase, user.id, user.email),
        ensureUserPreferences(supabase, user.id),
        supabase.from('skills').select('*').eq('user_id', user.id),
        supabase
          .from('resumes')
          .select('id, version_name, target_category, file_name, is_primary')
          .eq('user_id', user.id)
          .order('is_primary', { ascending: false }),
      ]);

      if (skillsRes.error) throw new HttpError(500, 'SKILLS_FETCH_FAILED', skillsRes.error.message);
      if (resumesRes.error) {
        throw new HttpError(500, 'RESUMES_FETCH_FAILED', resumesRes.error.message);
      }

      res.json({
        profile: mapProfileRow(profileRow as ProfileRow),
        preferences: mapPreferencesRow(prefsRow),
        skills: ((skillsRes.data ?? []) as SkillRow[]).map(mapSkillRow),
        resumes: resumesRes.data ?? [],
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/by-job/:jobId', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const { data: appRow, error } = await supabase
        .from('applications')
        .select('*')
        .eq('user_id', user.id)
        .eq('job_id', req.params.jobId)
        .maybeSingle();

      if (error) throw new HttpError(500, 'APP_FETCH_FAILED', error.message);
      if (!appRow) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No prepared application for this job.' } });
        return;
      }

      res.json({ application: appRow });
    } catch (err) {
      next(err);
    }
  });

  router.post('/prepare', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const body = PrepareApplicationSchema.parse(req.body);

      const { data: existingApp } = await supabase
        .from('applications')
        .select('*')
        .eq('user_id', user.id)
        .eq('job_id', body.jobId)
        .maybeSingle();

      if (existingApp) {
        if (body.reuseIfExists) {
          res.status(200).json({ application: existingApp, reused: true });
          return;
        }
        throw new HttpError(
          409,
          'DUPLICATE_APPLICATION',
          `An application for this job already exists (status: ${existingApp.status}).`
        );
      }

      const [jobRes, matchRes, resumesRes, skillsRes, profileRow, prefsRow] = await Promise.all([
        supabase.from('jobs').select('*').eq('id', body.jobId).eq('user_id', user.id).maybeSingle(),
        supabase
          .from('job_matches')
          .select('*')
          .eq('job_id', body.jobId)
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase.from('resumes').select('*').eq('user_id', user.id),
        supabase.from('skills').select('*').eq('user_id', user.id),
        ensureUserProfile(supabase, user.id, user.email),
        ensureUserPreferences(supabase, user.id),
      ]);

      if (jobRes.error || !jobRes.data) {
        throw new HttpError(404, 'JOB_NOT_FOUND', 'Job not found.');
      }
      if (resumesRes.error) {
        throw new HttpError(500, 'RESUMES_FETCH_FAILED', resumesRes.error.message);
      }

      const job = mapJobRow(jobRes.data as JobRow);
      const resumes = ((resumesRes.data ?? []) as ResumeRow[]).map(mapResumeRow);
      if (resumes.length === 0) {
        throw new HttpError(
          400,
          'NO_RESUME',
          'Upload at least one resume before preparing an application.'
        );
      }

      const profile = mapProfileRow(profileRow as ProfileRow);
      const skills = ((skillsRes.data ?? []) as SkillRow[]).map(mapSkillRow);
      const prefs = mapPreferencesRow(prefsRow);

      const resumeSelection = selectBestResume(resumes, job);
      const generated = await prepareAppFn({
        profile,
        skills,
        job,
        questions: body.questions,
        noticePeriodDays: prefs.noticePeriodDays,
      });

      const overallScore = matchRes.data ? Number(matchRes.data.overall_score) : 0;
      const mandatoryMet = matchRes.data ? Boolean(matchRes.data.mandatory_requirements_met) : false;

      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      const { count: dailyAutoCount } = await supabase
        .from('applications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('mode', 'automatic')
        .eq('status', 'submitted')
        .gte('applied_at', todayStart.toISOString());

      const eligibility = evaluateSubmissionEligibility({
        portalId: job.portalName,
        job,
        overallScore,
        autoApplyMinScore: prefs.autoApplyMinScore,
        mandatoryRequirementsMet: mandatoryMet,
        hasSelectedResume: true,
        unansweredQuestionsCount: generated.unansweredQuestions.length,
        duplicateApplicationExists: false,
        dailyAutoSubmittedCount: dailyAutoCount ?? 0,
        dailyAutoApplyLimit: prefs.dailyAutoApplyLimit,
        containsLegalOrSensitiveConsent: generated.containsLegalOrSensitiveConsent,
      });

      const initialStatus: ApplicationStatus =
        eligibility.mode === 'manual_handoff' ? 'awaiting_approval' : 'awaiting_approval';

      const idempotencyKey = crypto
        .createHash('sha256')
        .update(`${user.id}:${job.id}`)
        .digest('hex');

      const { data: appRow, error: insertErr } = await supabase
        .from('applications')
        .insert({
          user_id: user.id,
          job_id: job.id,
          job_match_id: matchRes.data?.id ?? null,
          resume_id: resumeSelection.selectedResume.id,
          portal_name: job.portalName,
          status: initialStatus,
          mode: eligibility.mode,
          cover_letter: generated.coverLetter,
          form_answers: generated.formAnswers,
          unanswered_questions: generated.unansweredQuestions,
          idempotency_key: idempotencyKey,
        })
        .select('*')
        .single();

      if (insertErr || !appRow) {
        throw new HttpError(
          500,
          'APPLICATION_CREATE_FAILED',
          insertErr?.message ?? 'Failed to save prepared application.'
        );
      }

      await supabase.from('approvals').insert({
        user_id: user.id,
        application_id: appRow.id,
        status: 'pending',
        reviewer_notes: eligibility.reasons.join(' '),
      });

      await supabase.from('application_events').insert({
        user_id: user.id,
        application_id: appRow.id,
        event_type: 'application.prepared',
        previous_status: null,
        new_status: initialStatus,
        actor: 'ai',
        details: {
          resumeReason: resumeSelection.reason,
          eligibility,
        },
      });

      res.status(201).json({
        application: appRow,
        eligibility,
        resumeSelectionReason: resumeSelection.reason,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/decision', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const appId = req.params.id;
      const body = DecisionSchema.parse(req.body);

      const { data: existing, error: fetchErr } = await supabase
        .from('applications')
        .select('*')
        .eq('id', appId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (fetchErr) throw new HttpError(500, 'APP_FETCH_FAILED', fetchErr.message);
      if (!existing) throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'Application not found.');

      const currentStatus = existing.status as ApplicationStatus;
      let nextStatus: ApplicationStatus = currentStatus;
      let approvalStatus: 'pending' | 'approved' | 'rejected' | 'edited' | 'manual_completed' =
        'pending';

      const appUpdates: Record<string, unknown> = {};
      if (body.editedAnswers) {
        appUpdates.form_answers = body.editedAnswers;
        appUpdates.unanswered_questions = body.editedAnswers
          .filter((a) => !a.answer.trim())
          .map((a) => a.question);
      }
      if (body.editedResumeId) {
        appUpdates.resume_id = body.editedResumeId;
      }
      if (body.editedCoverLetter !== undefined) {
        appUpdates.cover_letter = body.editedCoverLetter;
      }

      if (body.action === 'approve') {
        nextStatus = existing.mode === 'manual_handoff' ? 'manual_handoff' : 'approved';
        approvalStatus = 'approved';
      } else if (body.action === 'reject') {
        nextStatus = 'rejected';
        approvalStatus = 'rejected';
      } else if (body.action === 'edit') {
        approvalStatus = 'edited';
      } else if (body.action === 'complete_manual') {
        if (!body.confirmationId) {
          throw new HttpError(
            400,
            'CONFIRMATION_REQUIRED',
            'Provide a submission confirmation reference or receipt note before marking an application as submitted.'
          );
        }
        nextStatus = 'submitted';
        approvalStatus = 'manual_completed';
        appUpdates.submission_confirmation_id = body.confirmationId;
        appUpdates.submission_confirmed_at = new Date().toISOString();
        appUpdates.applied_at = new Date().toISOString();
      }

      if (!canTransitionApplicationStatus(currentStatus, nextStatus)) {
        throw new HttpError(
          409,
          'INVALID_STATUS_TRANSITION',
          `Cannot transition application from "${currentStatus}" to "${nextStatus}".`
        );
      }

      appUpdates.status = nextStatus;

      const { data: updatedApp, error: updateErr } = await supabase
        .from('applications')
        .update(appUpdates)
        .eq('id', appId)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (updateErr || !updatedApp) {
        throw new HttpError(500, 'APP_UPDATE_FAILED', updateErr?.message ?? 'Update failed.');
      }

      await supabase
        .from('approvals')
        .update({
          status: approvalStatus,
          reviewer_notes: body.notes,
          edited_answers: body.editedAnswers ?? null,
          edited_resume_id: body.editedResumeId ?? null,
          decided_at: new Date().toISOString(),
        })
        .eq('application_id', appId)
        .eq('user_id', user.id);

      await supabase.from('application_events').insert({
        user_id: user.id,
        application_id: appId,
        event_type: `approval.${body.action}`,
        previous_status: currentStatus,
        new_status: nextStatus,
        actor: 'user',
        details: { notes: body.notes, confirmationId: body.confirmationId ?? null },
      });

      await writeAuditLog(supabase, {
        userId: user.id,
        action: `application.${body.action}`,
        resourceType: 'application',
        resourceId: appId,
        metadata: { previousStatus: currentStatus, nextStatus },
      });

      res.json({ application: updatedApp });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/status', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const appId = req.params.id;
      const body = OutcomeUpdateSchema.parse(req.body);

      const { data: existing } = await supabase
        .from('applications')
        .select('*')
        .eq('id', appId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!existing) throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'Application not found.');

      const prev = existing.status as ApplicationStatus;
      if (!canTransitionApplicationStatus(prev, body.status)) {
        throw new HttpError(
          409,
          'INVALID_STATUS_TRANSITION',
          `Cannot transition application from "${prev}" to "${body.status}".`
        );
      }

      const { data: updated, error } = await supabase
        .from('applications')
        .update({ status: body.status })
        .eq('id', appId)
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (error || !updated) {
        throw new HttpError(500, 'APP_STATUS_FAILED', error?.message ?? 'Update failed.');
      }

      await supabase.from('application_events').insert({
        user_id: user.id,
        application_id: appId,
        event_type: 'application.outcome_updated',
        previous_status: prev,
        new_status: body.status,
        actor: 'user',
        details: { notes: body.notes ?? '' },
      });

      res.json({ application: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
