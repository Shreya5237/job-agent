import {
  PolicyCompliantPortalConnector,
  type DiscoveredJobPayload,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const LINKEDIN_POLICY: PortalPolicyProfile = {
  portalId: 'linkedin',
  portalName: 'LinkedIn Jobs',
  category: 'general',
  officialApiStatus:
    'Job Posting API is restricted to approved LinkedIn Talent Solutions ATS/enterprise partners; no open candidate auto-apply API.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'LinkedIn User Agreement Section 8.2 prohibits automated bots, scrapers, and auto-apply browser automation. Discovery uses authorized job-alert emails or manual URL import; applications use human handoff.',
  urlHosts: ['linkedin.com'],
};

export class LinkedInConnector extends PolicyCompliantPortalConnector {
  readonly policy = LINKEDIN_POLICY;

  override ingestAuthorizedAlert(input: {
    rawEmailOrFeed: string;
    format: 'email_text' | 'rss_xml';
  }): DiscoveredJobPayload[] {
    const items = super.ingestAuthorizedAlert(input);
    return items.filter((item) => item.canonicalUrl.includes('/jobs/'));
  }
}
