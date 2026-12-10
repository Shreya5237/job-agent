'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { PORTAL_CATALOG, type JobRecord, type PortalId } from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

export default function JobsPage() {
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [portalFilter, setPortalFilter] = useState('');
  const [redisAvailable, setRedisAvailable] = useState<boolean | null>(null);

  // Manual import state (real user-provided jobs only)
  const [showImport, setShowImport] = useState(false);
  const [portalName, setPortalName] = useState<PortalId>('linkedin');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [title, setTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState<'remote' | 'hybrid' | 'onsite' | 'unknown'>('unknown');
  const [salaryRaw, setSalaryRaw] = useState('');
  const [descriptionRaw, setDescriptionRaw] = useState('');
  const [importing, setImporting] = useState(false);

  async function loadJobs() {
    try {
      const qs = portalFilter ? `?portal=${encodeURIComponent(portalFilter)}` : '';
      const [jobsRes, statusRes] = await Promise.all([
        apiFetch<{ jobs: JobRecord[] }>(`/api/jobs${qs}`),
        apiFetch<{ redisAvailable: boolean }>('/api/discovery/status'),
      ]);
      setJobs(jobsRes.jobs);
      setRedisAvailable(statusRes.redisAvailable);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load jobs.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadJobs();
  }, [portalFilter]);

  async function handleManualImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<{
        status: 'inserted' | 'duplicate';
        duplicateReason: string | null;
        job: JobRecord;
      }>('/api/jobs/manual-import', {
        method: 'POST',
        body: JSON.stringify({
          portalName,
          canonicalUrl,
          title,
          companyName,
          location,
          workMode,
          salaryRaw,
          descriptionRaw,
        }),
      });

      if (res.status === 'duplicate') {
        setNotice(`Duplicate job detected (${res.duplicateReason}); existing record updated.`);
      } else {
        setNotice(`Imported "${res.job.title}" at ${res.job.companyName}.`);
      }

      setShowImport(false);
      setCanonicalUrl('');
      setTitle('');
      setCompanyName('');
      setLocation('');
      setSalaryRaw('');
      setDescriptionRaw('');
      await loadJobs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import job.');
    } finally {
      setImporting(false);
    }
  }

  async function handleExpireStale() {
    setError(null);
    try {
      const res = await apiFetch<{ expiredCount: number }>('/api/jobs/expire-stale', {
        method: 'POST',
      });
      setNotice(`Marked ${res.expiredCount} expired job(s) inactive.`);
      await loadJobs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check expired jobs.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Discovered Jobs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Normalized, deduplicated job opportunities. Redis/BullMQ queue:{' '}
            <span className="font-semibold">
              {redisAvailable === null
                ? 'checking...'
                : redisAvailable
                  ? 'Online'
                  : 'Offline (manual import active)'}
            </span>
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExpireStale}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Expire Stale
          </button>
          <button
            type="button"
            onClick={() => setShowImport(!showImport)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" /> Import Real Job URL
          </button>
        </div>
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

      {showImport && (
        <form
          onSubmit={handleManualImport}
          className="rounded-xl border border-indigo-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Import Verified Job Posting (Deduplicated Automatically)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Portal</label>
              <select
                value={portalName}
                onChange={(e) => setPortalName(e.target.value as PortalId)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                {PORTAL_CATALOG.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Job Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Company</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Original Job URL</label>
              <input
                type="url"
                required
                value={canonicalUrl}
                onChange={(e) => setCanonicalUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Work Mode</label>
              <select
                value={workMode}
                onChange={(e) =>
                  setWorkMode(e.target.value as 'remote' | 'hybrid' | 'onsite' | 'unknown')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="unknown">Unknown</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">Onsite</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Full Job Description
            </label>
            <textarea
              required
              minLength={30}
              rows={4}
              value={descriptionRaw}
              onChange={(e) => setDescriptionRaw(e.target.value)}
              placeholder="Paste the complete job description..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              {importing ? 'Importing...' : 'Save Job'}
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-3">
        <label className="text-xs font-semibold text-slate-600">Filter by Portal:</label>
        <select
          value={portalFilter}
          onChange={(e) => setPortalFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          <option value="">All 16 Portals</option>
          {PORTAL_CATALOG.map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading jobs...</p>
      ) : jobs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No jobs stored yet. Import a real job URL above or connect an authorized portal feed in
          Phase 4.
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{job.title}</span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    {job.portalName}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      job.isActive
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {job.isActive ? 'Active' : 'Expired'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {job.companyName} · {job.location || 'Location unspecified'} · {job.workMode}
                </p>
              </div>

              <a
                href={job.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
              >
                Open Job <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
