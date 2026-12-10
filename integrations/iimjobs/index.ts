import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const IIMJOBS_POLICY: PortalPolicyProfile = {
  portalId: 'iimjobs',
  portalName: 'IIMJobs',
  category: 'experienced_specialized',
  officialApiStatus: 'No public API (Info Edge property); enterprise ATS pipelines only.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Info Edge ToS strictly prohibits automated scraping and bot submissions. Supports alert ingestion / manual import and manual handoff.',
  urlHosts: ['iimjobs.com'],
};

export class IimjobsConnector extends PolicyCompliantPortalConnector {
  readonly policy = IIMJOBS_POLICY;
}
