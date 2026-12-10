import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../middleware/error-handler.js';

const NotificationPrefsSchema = z.object({
  notifyHighMatch: z.boolean(),
  notifyApprovalNeeded: z.boolean(),
  notifySubmitted: z.boolean(),
  notifyFailed: z.boolean(),
  notifyConnectionExpired: z.boolean(),
  notifyInterview: z.boolean(),
  dailyReportEnabled: z.boolean(),
  dailyReportTimeUtc: z.string().regex(/^\d{2}:\d{2}$/, 'Must be HH:MM UTC'),
});

export function createReportsRouter(): Router {
  const router = Router();

  router.get('/analytics', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const [appsRes, matchesRes, jobsRes] = await Promise.all([
        supabase.from('applications').select('*').eq('user_id', user.id),
        supabase.from('job_matches').select('*').eq('user_id', user.id),
        supabase.from('jobs').select('id, company_name, portal_name, title').eq('user_id', user.id),
      ]);

      if (appsRes.error) throw new HttpError(500, 'ANALYTICS_FAILED', appsRes.error.message);
      if (matchesRes.error) throw new HttpError(500, 'ANALYTICS_FAILED', matchesRes.error.message);
      if (jobsRes.error) throw new HttpError(500, 'ANALYTICS_FAILED', jobsRes.error.message);

      const apps = appsRes.data ?? [];
      const matches = matchesRes.data ?? [];
      const jobsMap = new Map((jobsRes.data ?? []).map((j) => [j.id as string, j]));

      const byPortal: Record<string, number> = {};
      const byCompany: Record<string, number> = {};
      const byStatus: Record<string, number> = {};

      for (const app of apps) {
        const portal = String(app.portal_name ?? 'unknown');
        byPortal[portal] = (byPortal[portal] ?? 0) + 1;

        const status = String(app.status ?? 'unknown');
        byStatus[status] = (byStatus[status] ?? 0) + 1;

        const job = jobsMap.get(app.job_id as string);
        const company = String(job?.company_name ?? 'Unknown');
        byCompany[company] = (byCompany[company] ?? 0) + 1;
      }

      const scoreDistribution = {
        '90-100': matches.filter((m) => Number(m.overall_score) >= 90).length,
        '80-89': matches.filter((m) => Number(m.overall_score) >= 80 && Number(m.overall_score) < 90).length,
        '70-79': matches.filter((m) => Number(m.overall_score) >= 70 && Number(m.overall_score) < 80).length,
        '<70': matches.filter((m) => Number(m.overall_score) < 70).length,
      };

      const submittedCount = apps.filter((a) =>
        ['submitted', 'under_review', 'interview', 'rejected', 'offered'].includes(String(a.status))
      ).length;
      const interviewCount = apps.filter((a) =>
        ['interview', 'offered'].includes(String(a.status))
      ).length;

      res.json({
        totalApplications: apps.length,
        submittedCount,
        interviewCount,
        interviewConversionRate:
          submittedCount > 0 ? Math.round((interviewCount / submittedCount) * 1000) / 10 : 0,
        byPortal,
        byCompany,
        byStatus,
        scoreDistribution,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const { data } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      res.json({ preferences: data });
    } catch (err) {
      next(err);
    }
  });

  router.put('/notifications', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const body = NotificationPrefsSchema.parse(req.body);

      const { data, error } = await supabase
        .from('notification_preferences')
        .upsert(
          {
            user_id: user.id,
            notify_high_match: body.notifyHighMatch,
            notify_approval_needed: body.notifyApprovalNeeded,
            notify_submitted: body.notifySubmitted,
            notify_failed: body.notifyFailed,
            notify_connection_expired: body.notifyConnectionExpired,
            notify_interview: body.notifyInterview,
            daily_report_enabled: body.dailyReportEnabled,
            daily_report_time_utc: body.dailyReportTimeUtc,
          },
          { onConflict: 'user_id' }
        )
        .select('*')
        .single();

      if (error) throw new HttpError(500, 'NOTIF_PREFS_FAILED', error.message);
      res.json({ preferences: data });
    } catch (err) {
      next(err);
    }
  });

  router.get('/daily', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const { data, error } = await supabase
        .from('daily_reports')
        .select('*')
        .eq('user_id', user.id)
        .order('report_date', { ascending: false })
        .limit(14);

      if (error) throw new HttpError(500, 'DAILY_REPORTS_FETCH_FAILED', error.message);
      res.json({ reports: data ?? [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/daily/generate', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const reportDate = new Date().toISOString().slice(0, 10);

      const [jobsRes, matchesRes, appsRes] = await Promise.all([
        supabase.from('jobs').select('id, title, company_name, portal_name, canonical_url').eq('user_id', user.id),
        supabase
          .from('job_matches')
          .select('*')
          .eq('user_id', user.id)
          .order('overall_score', { ascending: false }),
        supabase.from('applications').select('id, status').eq('user_id', user.id),
      ]);

      if (jobsRes.error || matchesRes.error || appsRes.error) {
        throw new HttpError(500, 'DAILY_REPORT_QUERY_FAILED', 'Failed to query report data.');
      }

      const jobsMap = new Map((jobsRes.data ?? []).map((j) => [j.id as string, j]));
      const matches = matchesRes.data ?? [];
      const apps = appsRes.data ?? [];

      const topMatches = matches.slice(0, 10).map((m) => {
        const job = jobsMap.get(m.job_id as string);
        return {
          jobId: m.job_id,
          title: job?.title ?? 'Unknown Role',
          company: job?.company_name ?? 'Unknown Company',
          portal: job?.portal_name ?? 'unknown',
          score: Number(m.overall_score),
          url: job?.canonical_url ?? '',
        };
      });

      const totalDiscovered = (jobsRes.data ?? []).length;
      const totalRelevant = matches.filter((m) => Number(m.overall_score) >= 70).length;
      const submittedCount = apps.filter((a) => a.status === 'submitted').length;
      const awaitingApprovalCount = apps.filter((a) => a.status === 'awaiting_approval').length;
      const failedCount = apps.filter((a) => a.status === 'failed').length;
      const interviewCount = apps.filter((a) => a.status === 'interview').length;

      const reportMarkdown = [
        `# Daily Job Search Report (${reportDate})`,
        `- **Total Jobs Discovered**: ${totalDiscovered}`,
        `- **Total Relevant Jobs (70%+)**: ${totalRelevant}`,
        `- **Applications Submitted**: ${submittedCount}`,
        `- **Awaiting Approval**: ${awaitingApprovalCount}`,
        `- **Failed Applications**: ${failedCount}`,
        `- **Interview Invitations**: ${interviewCount}`,
        '',
        '## Top Matching Jobs',
        ...(topMatches.length === 0
          ? ['- No evaluated matches yet.']
          : topMatches.map(
              (m, i) => `${i + 1}. **${m.title}** at ${m.company} (${m.portal}) — ${m.score}%`
            )),
      ].join('\n');

      const { data: saved, error: saveErr } = await supabase
        .from('daily_reports')
        .upsert(
          {
            user_id: user.id,
            report_date: reportDate,
            total_discovered: totalDiscovered,
            total_relevant: totalRelevant,
            top_matches: topMatches,
            submitted_count: submittedCount,
            awaiting_approval_count: awaitingApprovalCount,
            failed_count: failedCount,
            interview_count: interviewCount,
            report_markdown: reportMarkdown,
          },
          { onConflict: 'user_id,report_date' }
        )
        .select('*')
        .single();

      if (saveErr || !saved) {
        throw new HttpError(500, 'DAILY_REPORT_SAVE_FAILED', saveErr?.message ?? 'Save failed.');
      }

      res.json({ report: saved });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
