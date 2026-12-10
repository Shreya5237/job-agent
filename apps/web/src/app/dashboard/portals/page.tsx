'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import type { ConnectorHealthReport, PortalId } from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

interface PortalWithPolicy extends ConnectorHealthReport {
  policy: {
    officialApiStatus: string;
    policySummary: string;
    supportedDiscoveryMethods: string[];
    submissionMode: string;
  };
  rateLimitPerHour: number;
  discoveryIntervalMinutes: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  general: 'Category A: General Job Search',
  tech_startups: 'Category B: Technology & Startups',
  freshers_students: 'Category C: Freshers & Students',
  experienced_specialized: 'Category D: Experienced & Specialized',
};

export default function PortalsPage() {
  const [portals, setPortals] = useState<PortalWithPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [activePortalId, setActivePortalId] = useState<PortalId | null>(null);
  const [ingestFormat, setIngestFormat] = useState<'email_text' | 'rss_xml'>('email_text');
  const [rawAlert, setRawAlert] = useState('');
  const [ingesting, setIngesting] = useState(false);

  async function loadPortals() {
    try {
      const res = await apiFetch<{ portals: PortalWithPolicy[] }>('/api/portals');
      setPortals(res.portals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load portals.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPortals();
  }, []);

  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    if (!activePortalId) return;
    setIngesting(true);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<{
        extractedCount: number;
        insertedCount: number;
        duplicateCount: number;
      }>(`/api/portals/${activePortalId}/ingest-alert`, {
        method: 'POST',
        body: JSON.stringify({
          format: ingestFormat,
          rawEmailOrFeed: rawAlert,
        }),
      });

      setNotice(
        `Processed ${activePortalId}: extracted ${res.extractedCount} job link(s), inserted ${res.insertedCount}, skipped ${res.duplicateCount} duplicate(s).`
      );
      setActivePortalId(null);
      setRawAlert('');
      await loadPortals();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Alert ingestion failed.');
    } finally {
      setIngesting(false);
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Loading 16 portal connectors...</div>;

  const categories = ['general', 'tech_startups', 'freshers_students', 'experienced_specialized'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Portal Connections & Policy Matrix (All 16 Portals)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Each connector enforces verified API and automation policies: authorized job-alert /
          feed ingestion for discovery, and human handoff where bot submission is prohibited.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 shrink-0 mt-0.5 text-emerald-700" />
        <div>
          <p className="font-semibold">Policy-Compliant Architecture Active</p>
          <p className="mt-0.5 text-xs text-emerald-800">
            All 16 connectors support authorized alert/feed/manual discovery and full application
            preparation while strictly respecting platform anti-bot & CAPTCHA rules via Manual
            Handoff.
          </p>
        </div>
      </div>

      {activePortalId && (
        <form
          onSubmit={handleIngest}
          className="rounded-xl border-2 border-indigo-300 bg-white p-6 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Ingest Authorized Alert / Feed for {activePortalId}
            </h2>
            <select
              value={ingestFormat}
              onChange={(e) => setIngestFormat(e.target.value as 'email_text' | 'rss_xml')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="email_text">Forwarded Job Alert Email Text</option>
              <option value="rss_xml">Authorized RSS / Atom XML</option>
            </select>
          </div>
          <textarea
            required
            rows={6}
            value={rawAlert}
            onChange={(e) => setRawAlert(e.target.value)}
            placeholder="Paste job alert email body or RSS/Atom XML here..."
            className="w-full rounded-lg border border-slate-300 p-3 text-xs font-mono"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActivePortalId(null)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={ingesting}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              {ingesting ? 'Ingesting...' : 'Extract & Deduplicate Jobs'}
            </button>
          </div>
        </form>
      )}

      {categories.map((cat) => {
        const items = portals.filter((p) => p.category === cat);
        return (
          <section key={cat} className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              {CATEGORY_LABELS[cat]}
            </h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Portal</th>
                    <th className="px-4 py-3">Auth / Sync</th>
                    <th className="px-4 py-3">Capabilities</th>
                    <th className="px-4 py-3">Verified API & Automation Policy</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((p) => (
                    <tr key={p.portalId}>
                      <td className="px-4 py-3 font-semibold text-slate-900 align-top">
                        {p.portalName}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 align-top">
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                          {p.authStatus}
                        </span>
                        <div className="mt-1 text-[11px] text-slate-500">
                          {p.lastSuccessfulSync
                            ? `Synced ${new Date(p.lastSuccessfulSync).toLocaleDateString()}`
                            : 'Not synced yet'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 align-top space-y-1">
                        <div>Discovery: Alert / Manual</div>
                        <div>Prep: AI Answers & Resume</div>
                        <div className="text-amber-700 font-medium">
                          Submit: Manual Handoff
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 align-top max-w-md">
                        <p className="font-medium text-slate-800">{p.policy.officialApiStatus}</p>
                        <p className="mt-1 text-[11px] text-slate-500">{p.policy.policySummary}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <button
                          type="button"
                          onClick={() => setActivePortalId(p.portalId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Ingest Alert
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
