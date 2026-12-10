'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, BarChart3, Bell, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface AnalyticsData {
  totalApplications: number;
  submittedCount: number;
  interviewCount: number;
  interviewConversionRate: number;
  byPortal: Record<string, number>;
  byCompany: Record<string, number>;
  byStatus: Record<string, number>;
  scoreDistribution: Record<string, number>;
}

interface DailyReportRow {
  id: string;
  report_date: string;
  total_discovered: number;
  total_relevant: number;
  submitted_count: number;
  awaiting_approval_count: number;
  failed_count: number;
  interview_count: number;
  report_markdown: string;
}

export default function ReportsAndAnalyticsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [reports, setReports] = useState<DailyReportRow[]>([]);
  const [notifPrefs, setNotifPrefs] = useState({
    notifyHighMatch: true,
    notifyApprovalNeeded: true,
    notifySubmitted: true,
    notifyFailed: true,
    notifyConnectionExpired: true,
    notifyInterview: true,
    dailyReportEnabled: true,
    dailyReportTimeUtc: '18:00',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [aRes, rRes, nRes] = await Promise.all([
        apiFetch<AnalyticsData>('/api/reports/analytics'),
        apiFetch<{ reports: DailyReportRow[] }>('/api/reports/daily'),
        apiFetch<{ preferences: Record<string, unknown> | null }>('/api/reports/notifications'),
      ]);
      setAnalytics(aRes);
      setReports(rRes.reports);
      if (nRes.preferences) {
        const p = nRes.preferences;
        setNotifPrefs({
          notifyHighMatch: Boolean(p.notify_high_match ?? true),
          notifyApprovalNeeded: Boolean(p.notify_approval_needed ?? true),
          notifySubmitted: Boolean(p.notify_submitted ?? true),
          notifyFailed: Boolean(p.notify_failed ?? true),
          notifyConnectionExpired: Boolean(p.notify_connection_expired ?? true),
          notifyInterview: Boolean(p.notify_interview ?? true),
          dailyReportEnabled: Boolean(p.daily_report_enabled ?? true),
          dailyReportTimeUtc: String(p.daily_report_time_utc ?? '18:00'),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleGenerateReport() {
    setError(null);
    try {
      await apiFetch('/api/reports/daily/generate', { method: 'POST' });
      setNotice("Generated today's daily job search report.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate daily report.');
    }
  }

  async function handleSaveNotifications(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/reports/notifications', {
        method: 'PUT',
        body: JSON.stringify(notifPrefs),
      });
      setNotice('Notification preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save notification settings.');
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Loading analytics & reports...</div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Analytics, Notifications & Daily Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track portal performance, match-score distributions, conversion rates, and daily
            summaries.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateReport}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Generate Today&apos;s Report
        </button>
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

      {analytics && (
        <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Total Applications</p>
            <p className="mt-1 text-2xl font-bold">{analytics.totalApplications}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Submitted</p>
            <p className="mt-1 text-2xl font-bold">{analytics.submittedCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Interviews / Offers</p>
            <p className="mt-1 text-2xl font-bold">{analytics.interviewCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Interview Conversion Rate</p>
            <p className="mt-1 text-2xl font-bold">{analytics.interviewConversionRate}%</p>
          </div>
        </section>
      )}

      {analytics && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              Match Score Distribution
            </h2>
            {Object.entries(analytics.scoreDistribution).map(([bucket, count]) => (
              <div key={bucket} className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{bucket}%</span>
                <span className="font-bold text-slate-900">{count}</span>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Applications by Portal</h2>
            {Object.keys(analytics.byPortal).length === 0 ? (
              <p className="text-xs text-slate-500">No applications recorded yet.</p>
            ) : (
              Object.entries(analytics.byPortal).map(([portal, count]) => (
                <div key={portal} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{portal}</span>
                  <span className="font-bold text-slate-900">{count}</span>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveNotifications}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-600" />
            Notification Preferences
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {(
              [
                ['notifyHighMatch', 'High-match job discovered'],
                ['notifyApprovalNeeded', 'Application awaiting approval'],
                ['notifySubmitted', 'Application submitted'],
                ['notifyFailed', 'Application failed'],
                ['notifyConnectionExpired', 'Portal connection expired'],
                ['notifyInterview', 'Interview invitation detected'],
                ['dailyReportEnabled', 'Enable daily summary report'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifPrefs[key]}
                  onChange={(e) =>
                    setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600">Daily Report Time (UTC):</span>
              <input
                type="text"
                value={notifPrefs.dailyReportTimeUtc}
                onChange={(e) =>
                  setNotifPrefs({ ...notifPrefs, dailyReportTimeUtc: e.target.value })
                }
                className="w-20 rounded border border-slate-300 px-2 py-1"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
            >
              Save Settings
            </button>
          </div>
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Recent Daily Reports</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500">
              No daily reports generated yet. Click &quot;Generate Today&apos;s Report&quot;.
            </p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {reports.map((rep) => (
                <div key={rep.id} className="rounded-lg border border-slate-200 p-3 space-y-1">
                  <p className="text-xs font-bold text-slate-900">{rep.report_date}</p>
                  <pre className="whitespace-pre-wrap text-[11px] text-slate-700 font-sans">
                    {rep.report_markdown}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
