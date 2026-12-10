import type { PortalId } from '@job-agent/shared';
import { getPortalConnector } from '@job-agent/integrations';

export interface PermittedBrowserWorkflowResult {
  executed: boolean;
  confirmed: boolean;
  confirmationId: string | null;
  reason: string;
}

/**
 * Browser automation guard.
 * Refuses execution on any portal whose policy is manual_handoff_only or prohibited,
 * and never attempts to solve/bypass CAPTCHA, OTP, or MFA challenges.
 */
export async function executePermittedWorkflow(params: {
  portalId: PortalId;
  jobUrl: string;
}): Promise<PermittedBrowserWorkflowResult> {
  const connector = getPortalConnector(params.portalId);
  if (connector.policy.submissionMode === 'manual_handoff') {
    return {
      executed: false,
      confirmed: false,
      confirmationId: null,
      reason: `Automated browser submission blocked by policy for ${connector.portalName}. Complete manually via Approval Center.`,
    };
  }

  return {
    executed: false,
    confirmed: false,
    confirmationId: null,
    reason: 'No official permitted browser workflow is active for this portal.',
  };
}
