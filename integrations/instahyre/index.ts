import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const INSTAHYRE_POLICY: PortalPolicyProfile = {
  portalId: 'instahyre',
  portalName: 'Instahyre',
  category: 'tech_startups',
  officialApiStatus: 'No public developer API; enterprise ATS integrations only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Strict anti-bot WAF and ToS prohibit automated scraping or mass-apply bots. Uses authorized email alert ingestion / manual import and manual handoff.',
  urlHosts: ['instahyre.com'],
};

export class InstahyreConnector extends PolicyCompliantPortalConnector {
  readonly policy = INSTAHYRE_POLICY;
}
