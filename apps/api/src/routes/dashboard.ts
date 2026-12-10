import { Router } from 'express';
import { type ConnectorHealthReport } from '@job-agent/shared';
import { getAllPortalConnectors } from '@job-agent/integrations';
import { HttpError } from '../middleware/error-handler.js';
import { ensureUserProfile } from './profile.js';

export function createDashboardRouter(): Router {
  const router = Router();

  router.get('/overview', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const profileRow = await ensureUserProfile(supabase, user.id, user.email);

      const [
        resumesRes,
        skillsRes,
        jobsRes,
        matchesRes,
        applicationsRes,
        approvalsRes,
        portalAccountsRes,
      ] = await Promise.all([
        supabase.from('resumes').select('id, parse_status, is_primary').eq('user_id', user.id),
        supabase.from('skills').select('id, proficiency_tier').eq('user_id', user.id),
        supabase.from('jobs').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
        supabase.from('job_matches').select('id, overall_score').eq('user_id', user.id),
        supabase.from('applications').select('id, status').eq('user_id', user.id),
        supabase
          .from('approvals')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('status', 'pending'),
        supabase.from('portal_accounts').select('*').eq('user_id', user.id),
      ]);

      for (const result of [
        resumesRes,
        skillsRes,
        jobsRes,
        matchesRes,
        applicationsRes,
        approvalsRes,
        portalAccountsRes,
      ]) {
        if (result.error) {
          throw new HttpError(500, 'DASHBOARD_QUERY_FAILED', result.error.message);
        }
      }

      const resumes = resumesRes.data ?? [];
      const skills = skillsRes.data ?? [];
      const matches = matchesRes.data ?? [];
      const applications = applicationsRes.data ?? [];
      const portalAccounts = new Map(
        (portalAccountsRes.data ?? []).map((row) => [row.portal_name as string, row])
      );

      const skillsByTier = {
        professional: skills.filter((s) => s.proficiency_tier === 'professional').length,
        known: skills.filter((s) => s.proficiency_tier === 'known').length,
        learning: skills.filter((s) => s.proficiency_tier === 'learning').length,
        theoretical: skills.filter((s) => s.proficiency_tier === 'theoretical').length,
      };

      const statusCount = (status: string) =>
        applications.filter((a) => a.status === status).length;

      const portals: ConnectorHealthReport[] = getAllPortalConnectors().map((connector) => {
        const account = portalAccounts.get(connector.portalId);
        return {
          portalId: connector.portalId,
          portalName: connector.portalName,
          category: connector.category,
          authStatus: account?.auth_status ?? 'disconnected',
          discoveryAvailable: true,
          extractionAvailable: true,
          preparationAvailable: true,
          submissionAvailable: connector.policy.submissionMode !== 'manual_handoff',
          automationPermissionStatus:
            account?.automation_permission_status ?? connector.policy.automationPermissionStatus,
          lastSuccessfulSync: account?.last_synced_at ?? null,
          lastError: account?.last_error ?? null,
          isImplemented: true,
        };
      });

      const hasContactInfo = Boolean(profileRow.full_name && profileRow.email);
      const hasResume = resumes.length > 0;
      const hasParsedResume = resumes.some((r) => r.parse_status === 'parsed');
      const hasSkills = skills.length > 0;

      res.json({
        metrics: {
          totalJobsDiscovered: jobsRes.count ?? 0,
          relevantJobs: matches.filter((m) => Number(m.overall_score) >= 70).length,
          highMatchJobs: matches.filter((m) => Number(m.overall_score) >= 80).length,
          applicationsPrepared: statusCount('prepared'),
          applicationsSubmitted: statusCount('submitted'),
          pendingApprovals: approvalsRes.count ?? 0,
          failedApplications: statusCount('failed'),
          interviewInvitations: statusCount('interview'),
          rejections: statusCount('rejected'),
          offers: statusCount('offered'),
        },
        candidateReadiness: {
          profileVerified: profileRow.profile_verified,
          hasContactInfo,
          hasResume,
          hasParsedResume,
          hasSkills,
          resumeCount: resumes.length,
          skillsByTier,
        },
        portals,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
