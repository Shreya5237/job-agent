import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const MICHAEL_PAGE_POLICY: PortalPolicyProfile = {
  portalId: 'michael-page',
  portalName: 'Michael Page India',
  category: 'experienced_specialized',
  officialApiStatus: 'Recruitment consultancy portal; no open public developer API.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['authorized_rss_feed', 'email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Corporate terms forbid automated scraping or bot submission. Uses authorized feed/alert ingestion or manual URL import with manual handoff.',
  urlHosts: ['michaelpage.co.in'],
};

export class MichaelPageConnector extends PolicyCompliantPortalConnector {
  readonly policy = MICHAEL_PAGE_POLICY;
}
