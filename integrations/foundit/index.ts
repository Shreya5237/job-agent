import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const FOUNDIT_POLICY: PortalPolicyProfile = {
  portalId: 'foundit',
  portalName: 'Foundit',
  category: 'general',
  officialApiStatus:
    'No public consumer API; ATS integrations require enterprise contracts with Monster.com (India) Pvt. Ltd.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Foundit Terms of Use forbid unauthorized scraping and automated submission bots. Discovery via job alert emails or manual URL import; submission via manual handoff.',
  urlHosts: ['foundit.in'],
};

export class FounditConnector extends PolicyCompliantPortalConnector {
  readonly policy = FOUNDIT_POLICY;
}
