'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  Play,
  Settings,
  ShieldCheck,
} from 'lucide-react';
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
  const [redisAvailable, setRedisAvailable] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Alert ingestion modal state
  const [activePortalId, setActivePortalId] = useState<PortalId | null>(null);
  const [ingestFormat, setIngestFormat] = useState<'email_text' | 'rss_xml'>('email_text');
  const [rawAlert, setRawAlert] = useState('');
  const [ingesting, setIngesting] = useState(false);

  // Portal config modal state
  const [configPortal, setConfigPortal] = useState<PortalWithPolicy | null>(null);
  const [authStatus, setAuthStatus] = useState<
    'connected' | 'disconnected' | 'needs_authentication' | 'expired'
  >('disconnected');
  const [rateLimitPerHour, setRateLimitPerHour] = useState(30);
  const [discoveryIntervalMinutes, setDiscoveryIntervalMinutes] = useState(360);
  const [rssFeedUrl, setRssFeedUrl] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [queuingPortal, setQueuingPortal] = useState<PortalId | null>(null);

  async function loadPortals() {
    try {
      const [res, statusRes] = await Promise.all([
        apiFetch<{ portals: PortalWithPolicy[] }>('/api/portals'),
        apiFetch<{ redisAvailable: boolean }>('/api/discovery/status'),
      ]);
      setPortals(res.portals);
      setRedisAvailable(statusRes.redisAvailable);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load portals.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPortals();
  }, []);

  function openConfig(portal: PortalWithPolicy) {
    setConfigPortal(portal);
    setActivePortalId(null);
    setAuthStatus(portal.authStatus);
    setRateLimitPerHour(portal.rateLimitPerHour);
    setDiscoveryIntervalMinutes(portal.discoveryIntervalMinutes);
    setRssFeedUrl('');
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!configPortal) return;
    setSavingConfig(true);
    setError(null);
    setNotice(null);

    try {
      const payload: Record<string, unknown> = {
        authStatus,
        rateLimitPerHour,
        discoveryIntervalMinutes,
      };
      if (rssFeedUrl.trim()) {
        payload.apiCredentialsJson = JSON.stringify({ rssUrl: rssFeedUrl.trim() });
      }

      await apiFetch(`/api/portals/${configPortal.portalId}/config`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      setNotice(`Saved configuration for ${configPortal.portalName}.`);
      setConfigPortal(null);
      await loadPortals();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save portal config.');
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleQueueDiscovery(portalId: PortalId) {
    setQueuingPortal(portalId);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<{ queued: boolean; jobId: string }>('/api/discovery/enqueue', {
        method: 'POST',
        body: JSON.stringify({ portalId, limit: 25 }),
      });
      setNotice(`Queued background discovery for ${portalId} (Job ID: ${res.jobId}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enqueue discovery job.');
    } finally {
      setQueuingPortal(null);
    }
  }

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Portal Connections & Policy Matrix (All 16 Portals)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Each connector enforces verified API and automation policies: authorized job-alert /
            feed ingestion for discovery, and human handoff where bot submission is prohibited.
          </p>
        </div>
        <span
          className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${
            redisAvailable
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}
        >
          BullMQ Queue: {redisAvailable ? 'Redis Online' : 'Redis Offline'}
        </span>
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

      {configPortal && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-xl border-2 border-slate-300 bg-white p-6 shadow-md space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">
            Configure {configPortal.portalName}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700">Connection Status</label>
              <select
                value={authStatus}
                onChange={(e) =>
                  setAuthStatus(
                    e.target.value as
                      | 'connected'
                      | 'disconnected'
                      | 'needs_authentication'
                      | 'expired'
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value="connected">connected</option>
                <option value="disconnected">disconnected</option>
                <option value="needs_authentication">needs_authentication</option>
                <option value="expired">expired</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Rate Limit (req / hour)</label>
              <input
                type="number"
                min={1}
                max={300}
                value={rateLimitPerHour}
                onChange={(e) => setRateLimitPerHour(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Sync Interval (minutes)</label>
              <input
                type="number"
                min={15}
                max={1440}
                value={discoveryIntervalMinutes}
                onChange={(e) => setDiscoveryIntervalMinutes(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          {configPortal.policy.supportedDiscoveryMethods.includes('authorized_rss_feed') && (
            <div className="text-xs">
              <label className="block font-semibold text-slate-700">
                Authorized RSS / Atom Feed URL (encrypted at rest, optional)
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={rssFeedUrl}
                onChange={(e) => setRssFeedUrl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfigPortal(null)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingConfig}
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {savingConfig ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      )}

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
                    <th className="px-4 py-3">Actions</th>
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
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfigPortal(null);
                              setActivePortalId(p.portalId);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            Ingest Alert
                          </button>
                          <button
                            type="button"
                            onClick={() => openConfig(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Settings className="h-3.5 w-3.5" />
                            Configure
                          </button>
                          <button
                            type="button"
                            disabled={!redisAvailable || queuingPortal === p.portalId}
                            onClick={() => handleQueueDiscovery(p.portalId)}
                            title={
                              redisAvailable
                                ? 'Queue background discovery job'
                                : 'Requires Redis online'
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <Play className="h-3.5 w-3.5" />
                            {queuingPortal === p.portalId ? 'Queuing...' : 'Queue Sync'}
                          </button>
                        </div>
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
