import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const INTERNSHALA_POLICY: PortalPolicyProfile = {
  portalId: 'internshala',
  portalName: 'Internshala',
  category: 'freshers_students',
  officialApiStatus: 'No public developer API; B2B partner integrations only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Internshala ToS prohibits Puppeteer/Playwright/Selenium auto-apply scripts and scraping. Discovery via alert ingestion / manual import; submission via manual handoff.',
  urlHosts: ['internshala.com'],
};

export class InternshalaConnector extends PolicyCompliantPortalConnector {
  readonly policy = INTERNSHALA_POLICY;
}
