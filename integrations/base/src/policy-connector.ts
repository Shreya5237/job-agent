import type {
  AutomationPermissionStatus,
  ConnectorHealthReport,
  PortalCategory,
  PortalId,
} from '@job-agent/shared';
import type { DiscoveredJobPayload, DiscoveryQuery, PortalConnector } from './index.js';

export interface PortalPolicyProfile {
  portalId: PortalId;
  portalName: string;
  category: PortalCategory;
  officialApiStatus: string;
  automationPermissionStatus: AutomationPermissionStatus;
  supportedDiscoveryMethods: Array<'manual_url_import' | 'email_alert_ingest' | 'authorized_rss_feed' | 'partner_api'>;
  submissionMode: 'manual_handoff' | 'partner_api_only';
  policySummary: string;
  urlHosts: string[];
}

export interface AlertIngestInput {
  rawEmailOrFeed: string;
  format: 'email_text' | 'rss_xml';
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;!?]+$/, ''))));
}

export function parseRssOrAtomFeed(
  xml: string,
  portalId: PortalId
): DiscoveredJobPayload[] {
  const items: DiscoveredJobPayload[] = [];
  const itemRegex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let match: RegExpExecArray | null;

  const stripTags = (s: string) =>
    s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1] ?? '';
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkHrefMatch = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
    const linkTextMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<(?:description|summary|content)\b[^>]*>([\s\S]*?)<\/(?:description|summary|content)>/i);
    const guidMatch = block.match(/<(?:guid|id)\b[^>]*>([\s\S]*?)<\/(?:guid|id)>/i);
    const pubDateMatch = block.match(/<(?:pubDate|published|updated)\b[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i);

    const title = titleMatch ? stripTags(titleMatch[1] ?? '') : '';
    const link = linkHrefMatch?.[1]?.trim() ?? (linkTextMatch ? stripTags(linkTextMatch[1] ?? '') : '');
    const descriptionRaw = descMatch ? stripTags(descMatch[1] ?? '') : title;

    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    // Heuristic split for "Role at Company" or "Role - Company"
    let parsedTitle = title;
    let companyName = 'Unknown Company';
    const atSplit = title.split(/\s+at\s+/i);
    if (atSplit.length >= 2) {
      parsedTitle = atSplit[0]!.trim();
      companyName = atSplit.slice(1).join(' at ').trim();
    } else {
      const dashSplit = title.split(/\s+-\s+/);
      if (dashSplit.length >= 2) {
        parsedTitle = dashSplit[0]!.trim();
        companyName = dashSplit[1]!.trim();
      }
    }

    items.push({
      portalId,
      portalJobId: guidMatch ? stripTags(guidMatch[1] ?? '').slice(0, 120) : link,
      canonicalUrl: link,
      title: parsedTitle,
      companyName,
      location: '',
      descriptionRaw: descriptionRaw.length >= 20 ? descriptionRaw : `${parsedTitle} at ${companyName}`,
      postedAt: pubDateMatch ? new Date(stripTags(pubDateMatch[1] ?? '')).toISOString() : undefined,
    });
  }

  return items;
}

export function parseEmailAlertText(
  rawText: string,
  portalId: PortalId,
  allowedHosts: string[]
): DiscoveredJobPayload[] {
  const urls = extractUrlsFromText(rawText).filter((u) => {
    try {
      const host = new URL(u).hostname.toLowerCase();
      return allowedHosts.length === 0 || allowedHosts.some((h) => host.includes(h));
    } catch {
      return false;
    }
  });

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return urls.map((url, idx) => {
    // Find nearest descriptive line preceding the URL
    const lineIdx = lines.findIndex((l) => l.includes(url));
    const candidateLine =
      lineIdx > 0 ? lines[lineIdx - 1]! : lines[idx] ?? `Job Opportunity (${portalId})`;

    const parts = candidateLine.split(/\s+(?:at|-|\|)\s+/i);
    const title = (parts[0] ?? candidateLine).slice(0, 200);
    const companyName = (parts[1] ?? 'Listed on Portal').slice(0, 150);

    return {
      portalId,
      portalJobId: url,
      canonicalUrl: url,
      title,
      companyName,
      location: (parts[2] ?? '').slice(0, 150),
      descriptionRaw: candidateLine.length >= 30 ? candidateLine : `${title} - ${companyName} (${url})`,
    };
  });
}

export abstract class PolicyCompliantPortalConnector implements PortalConnector {
  abstract readonly policy: PortalPolicyProfile;

  get portalId(): PortalId {
    return this.policy.portalId;
  }
  get portalName(): string {
    return this.policy.portalName;
  }
  get category(): PortalCategory {
    return this.policy.category;
  }

  async getHealthReport(_userId: string): Promise<ConnectorHealthReport> {
    return {
      portalId: this.policy.portalId,
      portalName: this.policy.portalName,
      category: this.policy.category,
      authStatus: 'disconnected',
      discoveryAvailable: true, // via authorized alert/feed/manual import
      extractionAvailable: true,
      preparationAvailable: true,
      submissionAvailable: false, // manual handoff enforced where portal prohibits bot submit
      automationPermissionStatus: this.policy.automationPermissionStatus,
      lastSuccessfulSync: null,
      lastError: null,
      isImplemented: true,
    };
  }

  async discoverJobs(_userId: string, _query: DiscoveryQuery): Promise<DiscoveredJobPayload[]> {
    // Direct unauthenticated scraping or bot login is never performed for prohibited portals.
    // Discovery occurs via authorized feed/email alert ingestion or user-approved manual import.
    return [];
  }

  ingestAuthorizedAlert(input: AlertIngestInput): DiscoveredJobPayload[] {
    if (input.format === 'rss_xml') {
      return parseRssOrAtomFeed(input.rawEmailOrFeed, this.policy.portalId);
    }
    return parseEmailAlertText(
      input.rawEmailOrFeed,
      this.policy.portalId,
      this.policy.urlHosts
    );
  }
}
