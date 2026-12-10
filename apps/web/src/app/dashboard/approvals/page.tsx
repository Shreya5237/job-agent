'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import type { JobRecord } from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

interface FormAnswerItem {
  question: string;
  answer: string;
  confidence: 'verified' | 'needs_user_input';
  sourceEvidence: string;
}

interface ApplicationEntry {
  id: string;
  job_id: string;
  resume_id: string | null;
  portal_name: string;
  status: string;
  mode: string;
  cover_letter: string;
  form_answers: FormAnswerItem[];
  unanswered_questions: string[];
  submission_confirmation_id: string | null;
  job: JobRecord | null;
  resume: { id: string; version_name: string; target_category: string } | null;
  approval: { id: string; status: string; reviewer_notes: string } | null;
}

export default function ApprovalsAndTrackerPage() {
  const [applications, setApplications] = useState<ApplicationEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmationMap, setConfirmationMap] = useState<Record<string, string>>({});

  async function loadApps() {
    try {
      const res = await apiFetch<{ applications: ApplicationEntry[] }>('/api/applications');
      setApplications(res.applications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadApps();
  }, []);

  async function handleDecision(
    appId: string,
    action: 'approve' | 'reject' | 'complete_manual'
  ) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/applications/${appId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          confirmationId: confirmationMap[appId]?.trim() || undefined,
          notes: `Action: ${action}`,
        }),
      });
      setNotice(`Application updated (${action}).`);
      await loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    }
  }

  async function handleOutcome(
    appId: string,
    status: 'under_review' | 'interview' | 'rejected' | 'offered' | 'withdrawn'
  ) {
    setError(null);
    try {
      await apiFetch(`/api/applications/${appId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Outcome status updated to "${status}".`);
      await loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Outcome update failed.');
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Loading Approval Center...</div>;

  const pendingApprovals = applications.filter((a) =>
    ['awaiting_approval', 'manual_handoff'].includes(a.status)
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Approval Center & Application Tracker
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect prepared cover letters, answers, and selected resumes before submission.
          Submitted status is only recorded upon explicit confirmation.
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

      {/* Pending Approvals */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Awaiting Approval / Manual Handoff ({pendingApprovals.length})
        </h2>

        {pendingApprovals.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            No applications currently awaiting approval.
          </div>
        ) : (
          pendingApprovals.map((app) => (
            <div
              key={app.id}
              className="rounded-xl border border-indigo-200 bg-white p-6 shadow-sm space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900">{app.job?.title ?? 'Job'}</h3>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      {app.status} · {app.mode}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {app.job?.companyName} ({app.portal_name}) · Resume:{' '}
                    {app.resume?.version_name ?? 'Default'}
                  </p>
                </div>

                {app.job?.canonicalUrl && (
                  <a
                    href={app.job.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Open Original Job <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              {app.approval?.reviewer_notes && (
                <p className="text-xs rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-slate-700">
                  Policy / Eligibility Note: {app.approval.reviewer_notes}
                </p>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1">Prepared Cover Letter</p>
                <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 font-sans">
                  {app.cover_letter || '(No cover letter generated)'}
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleDecision(app.id, 'approve')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision(app.id, 'reject')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>

                <div className="flex-1 flex items-center justify-end gap-2">
                  <input
                    type="text"
                    placeholder="Confirmation ID / Email receipt ref..."
                    value={confirmationMap[app.id] ?? ''}
                    onChange={(e) =>
                      setConfirmationMap({ ...confirmationMap, [app.id]: e.target.value })
                    }
                    className="w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleDecision(app.id, 'complete_manual')}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Confirm Submitted Manually
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Full Application Tracker */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Application History ({applications.length})
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Role & Company</th>
                <th className="px-4 py-3">Portal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Confirmation Ref</th>
                <th className="px-4 py-3">Update Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {applications.map((app) => (
                <tr key={app.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {app.job?.title ?? 'Job'} · {app.job?.companyName}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{app.portal_name}</td>
                  <td className="px-4 py-3 font-semibold text-indigo-700">{app.status}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {app.submission_confirmation_id ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    {['submitted', 'under_review', 'interview'].includes(app.status) ? (
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            void handleOutcome(
                              app.id,
                              e.target.value as
                                | 'under_review'
                                | 'interview'
                                | 'rejected'
                                | 'offered'
                                | 'withdrawn'
                            );
                          }
                        }}
                        className="rounded border border-slate-300 px-2 py-1"
                      >
                        <option value="">Set outcome...</option>
                        <option value="under_review">Under Review</option>
                        <option value="interview">Interview</option>
                        <option value="offered">Offered</option>
                        <option value="rejected">Rejected</option>
                        <option value="withdrawn">Withdrawn</option>
                      </select>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
