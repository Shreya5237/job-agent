import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const HIRIST_POLICY: PortalPolicyProfile = {
  portalId: 'hirist',
  portalName: 'Hirist',
  category: 'tech_startups',
  officialApiStatus: 'No public API (Info Edge property); enterprise ATS integrations only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Info Edge Terms prohibit automated scraping and bot submissions. Uses alert ingestion / manual import and manual handoff.',
  urlHosts: ['hirist.tech', 'hirist.com'],
};

export class HiristConnector extends PolicyCompliantPortalConnector {
  readonly policy = HIRIST_POLICY;
}
