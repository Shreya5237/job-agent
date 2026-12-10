import {
  PolicyCompliantPortalConnector,
  type PortalPolicyProfile,
} from '@job-agent/integrations-base';

export const NAUKRI_POLICY: PortalPolicyProfile = {
  portalId: 'naukri',
  portalName: 'Naukri',
  category: 'general',
  officialApiStatus:
    'No public self-service developer API or RSS feed. Enterprise recruiter/ATS APIs require commercial Info Edge partnership.',
  automationPermissionStatus: 'manual_handoff_only',
  supportedDiscoveryMethods: ['email_alert_ingest', 'manual_url_import'],
  submissionMode: 'manual_handoff',
  policySummary:
    'Info Edge / Naukri Terms of Use prohibit unauthorized scraping, bots, and automated submissions. Enforces CAPTCHA/rate limiting. Discovery uses job alert ingestion or manual import with manual handoff.',
  urlHosts: ['naukri.com'],
};

export class NaukriConnector extends PolicyCompliantPortalConnector {
  readonly policy = NAUKRI_POLICY;
}
