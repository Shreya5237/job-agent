import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const APNA_POLICY: PortalPolicyProfile = {
  portalId: 'apna',
  portalName: 'Apna',
  category: 'freshers_students',
  officialApiStatus: 'No open public candidate API; enterprise recruiter integrations only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Apna ToS prohibits unauthorized bots and automated scraping. Supports alert ingestion / manual import and manual handoff.',
  urlHosts: ['apna.co'],
};

export class ApnaConnector extends PolicyCompliantPortalConnector {
  readonly policy = APNA_POLICY;
}
