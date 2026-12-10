import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const UNSTOP_POLICY: PortalPolicyProfile = {
  portalId: 'unstop',
  portalName: 'Unstop',
  category: 'freshers_students',
  officialApiStatus: 'No open public candidate API; enterprise/campus partner integrations only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Unstop ToS prohibits automated bots and scraping. Supports alert ingestion / manual import and manual handoff.',
  urlHosts: ['unstop.com'],
};

export class UnstopConnector extends PolicyCompliantPortalConnector {
  readonly policy = UNSTOP_POLICY;
}
