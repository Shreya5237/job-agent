import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const CUTSHORT_POLICY: PortalPolicyProfile = {
  portalId: 'cutshort',
  portalName: 'Cutshort',
  category: 'tech_startups',
  officialApiStatus:
    'Documented employer/workspace REST & MCP API exists for approved employers (strict rate limits & quotas), not for unauthenticated candidate auto-apply.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import', 'partner_api'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Automated candidate scraping outside approved partner credentials violates ToS. Supports alert/manual import and manual handoff.',
  urlHosts: ['cutshort.io'],
};

export class CutshortConnector extends PolicyCompliantPortalConnector {
  readonly policy = CUTSHORT_POLICY;
}
