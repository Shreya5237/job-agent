import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const GLASSDOOR_POLICY: PortalPolicyProfile = {
  portalId: 'glassdoor',
  portalName: 'Glassdoor',
  category: 'experienced_specialized',
  officialApiStatus:
    'Legacy public API is deprecated/restricted to approved enterprise partners.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Glassdoor enforces Cloudflare/CAPTCHA anti-bot protections and prohibits automated scraping or bot applications. Uses alert ingestion / manual import and manual handoff.',
  urlHosts: ['glassdoor.com', 'glassdoor.co.in'],
};

export class GlassdoorConnector extends PolicyCompliantPortalConnector {
  readonly policy = GLASSDOOR_POLICY;
}
