import type { ConnectorHealthReport, PortalCategory, PortalId } from '@job-agent/shared';

export interface DiscoveryQuery {
  keywords: string[];
  locations: string[];
  limit?: number;
}

export interface DiscoveredJobPayload {
  portalId: PortalId;
  portalJobId: string;
  canonicalUrl: string;
  title: string;
  companyName: string;
  location: string;
  descriptionRaw: string;
  postedAt?: string;
}

/**
 * Shared contract every portal connector (Phase 4) must implement.
 * Connectors must honestly report their actual authorization & capabilities
 * and must never bypass CAPTCHA, OTP, MFA, or anti-bot controls.
 */
export interface PortalConnector {
  readonly portalId: PortalId;
  readonly portalName: string;
  readonly category: PortalCategory;

  getHealthReport(userId: string): Promise<ConnectorHealthReport>;
  discoverJobs(userId: string, query: DiscoveryQuery): Promise<DiscoveredJobPayload[]>;
}

export * from './policy-connector.js';
