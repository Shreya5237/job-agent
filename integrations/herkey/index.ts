import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const HERKEY_POLICY: PortalPolicyProfile = {
  portalId: 'herkey',
  portalName: 'HerKey',
  category: 'experienced_specialized',
  officialApiStatus: 'No public developer API.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'HerKey Terms prohibit automated bots, scraping, and mass-apply scripts. Uses alert ingestion / manual import and manual handoff.',
  urlHosts: ['herkey.com', 'jobsforher.com'],
};

export class HerKeyConnector extends PolicyCompliantPortalConnector {
  readonly policy = HERKEY_POLICY;
}
