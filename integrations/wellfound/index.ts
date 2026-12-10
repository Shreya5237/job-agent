import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const WELLFOUND_POLICY: PortalPolicyProfile = {
  portalId: 'wellfound',
  portalName: 'Wellfound',
  category: 'tech_startups',
  officialApiStatus: 'No open public candidate API; ATS sync is employer-only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Wellfound Talent Terms explicitly prohibit automated harvesting, scraping, and auto-apply bots. Discovery via alert ingestion / manual import; submission via manual handoff.',
  urlHosts: ['wellfound.com', 'angel.co'],
};

export class WellfoundConnector extends PolicyCompliantPortalConnector {
  readonly policy = WELLFOUND_POLICY;
}
