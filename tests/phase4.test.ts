import { describe, expect, it } from 'vitest';
import { PORTAL_IDS } from '@job-agent/shared';
import { getAllPortalConnectors, getPortalConnector } from '@job-agent/integrations';

describe('Phase 4: All 16 Portal Connectors', () => {
  it('registers distinct connector modules for all 16 mandatory portals', () => {
    const connectors = getAllPortalConnectors();
    expect(connectors).toHaveLength(16);
    for (const id of PORTAL_IDS) {
      const connector = getPortalConnector(id);
      expect(connector.portalId).toBe(id);
      expect(connector.policy.policySummary.length).toBeGreaterThan(20);
      expect(connector.policy.submissionMode).toBe('manual_handoff');
    }
  });

  it('extracts real jobs from authorized email alerts and RSS feeds respecting portal hosts', () => {
    const linkedin = getPortalConnector('linkedin');
    const extracted = linkedin.ingestAuthorizedAlert({
      format: 'email_text',
      rawEmailOrFeed: `
Software Development Engineer I at Razorpay - Bengaluru
https://www.linkedin.com/jobs/view/3987654321
Unrelated link:
https://example.com/spam
      `,
    });

    expect(extracted).toHaveLength(1);
    expect(extracted[0]?.title).toBe('Software Development Engineer I');
    expect(extracted[0]?.companyName).toBe('Razorpay');

    const indeed = getPortalConnector('indeed');
    const rssExtracted = indeed.ingestAuthorizedAlert({
      format: 'rss_xml',
      rawEmailOrFeed: `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title>Backend Engineer - FinStack</title>
    <link>https://in.indeed.com/viewjob?jk=abc123</link>
    <description>Java Spring Boot PostgreSQL backend role</description>
    <guid>abc123</guid>
  </item>
</channel></rss>`,
    });

    expect(rssExtracted).toHaveLength(1);
    expect(rssExtracted[0]?.title).toBe('Backend Engineer');
    expect(rssExtracted[0]?.companyName).toBe('FinStack');
  });
});
