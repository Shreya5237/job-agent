import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const INDEED_POLICY: PortalPolicyProfile = {
  portalId: 'indeed',
  portalName: 'Indeed',
  category: 'general',
  officialApiStatus:
    'Job Sync API (GraphQL) and Indeed Apply API are strictly for approved ATS/employer partners to publish jobs and receive applications, not for candidate auto-apply.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['authorized_rss_feed', 'email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Automated candidate scraping or browser auto-apply is prohibited. Supports authorized alert/feed ingestion and manual URL import with manual handoff for submission.',
  urlHosts: ['indeed.com', 'indeed.co.in'],
};

export class IndeedConnector extends PolicyCompliantPortalConnector {
  readonly policy = INDEED_POLICY;
}
