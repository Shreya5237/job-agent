import type { JobRecord, PortalId } from '@job-agent/shared';
import { getPortalConnector } from '@job-agent/integrations';

export interface EligibilityInput {
  portalId: PortalId;
  job: Pick<JobRecord, 'isActive'>;
  overallScore: number;
  autoApplyMinScore: number;
  mandatoryRequirementsMet: boolean;
  hasSelectedResume: boolean;
  unansweredQuestionsCount: number;
  duplicateApplicationExists: boolean;
  dailyAutoSubmittedCount: number;
  dailyAutoApplyLimit: number;
  containsLegalOrSensitiveConsent: boolean;
}

export interface EligibilityDecision {
  mode: 'automatic' | 'manual_approval' | 'manual_handoff';
  eligibleForAutoSubmit: boolean;
  reasons: string[];
}

/**
 * Evaluates Mode A (Automatic) vs Mode B (Human Approval / Manual Handoff)
 * enforcing every safety rule from Section 8.
 */
export function evaluateSubmissionEligibility(input: EligibilityInput): EligibilityDecision {
  const connector = getPortalConnector(input.portalId);
  const reasons: string[] = [];

  if (connector.policy.submissionMode === 'manual_handoff') {
    reasons.push(
      `Portal "${connector.portalName}" requires manual handoff (${connector.policy.automationPermissionStatus}).`
    );
  }
  if (!input.job.isActive) {
    reasons.push('Job posting is inactive or expired.');
  }
  if (input.overallScore < input.autoApplyMinScore) {
    reasons.push(
      `Match score (${input.overallScore}%) is below auto-apply threshold (${input.autoApplyMinScore}%).`
    );
  }
  if (!input.mandatoryRequirementsMet) {
    reasons.push('One or more mandatory requirements are not satisfied.');
  }
  if (!input.hasSelectedResume) {
    reasons.push('No resume version selected.');
  }
  if (input.unansweredQuestionsCount > 0) {
    reasons.push(`${input.unansweredQuestionsCount} mandatory question(s) need candidate input.`);
  }
  if (input.duplicateApplicationExists) {
    reasons.push('An application already exists for this job.');
  }
  if (input.dailyAutoSubmittedCount >= input.dailyAutoApplyLimit) {
    reasons.push(
      `Daily automatic application limit (${input.dailyAutoApplyLimit}) reached.`
    );
  }
  if (input.containsLegalOrSensitiveConsent) {
    reasons.push('Application contains legal declarations or sensitive consent requiring human review.');
  }

  if (reasons.length === 0) {
    return {
      mode: 'automatic',
      eligibleForAutoSubmit: true,
      reasons: ['All Mode A automatic submission safeguards satisfied.'],
    };
  }

  const mode =
    connector.policy.submissionMode === 'manual_handoff'
      ? 'manual_handoff'
      : 'manual_approval';

  return {
    mode,
    eligibleForAutoSubmit: false,
    reasons,
  };
}
