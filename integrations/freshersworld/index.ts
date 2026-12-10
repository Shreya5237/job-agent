import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const FRESHERSWORLD_POLICY: PortalPolicyProfile = {
  portalId: 'freshersworld',
  portalName: 'Freshersworld',
  category: 'freshers_students',
  officialApiStatus: 'No public self-service API.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Freshersworld Terms of Use forbid automated crawling, scraping, and bot submissions. Uses alert ingestion / manual import and manual handoff.',
  urlHosts: ['freshersworld.com'],
};

export class FreshersworldConnector extends PolicyCompliantPortalConnector {
  readonly policy = FRESHERSWORLD_POLICY;
}
