'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Save,
  XCircle,
} from 'lucide-react';
import type { JobRecord, ResumeRecord } from '@job-agent/shared';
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

interface EditDraft {
  coverLetter: string;
  resumeId: string;
  answers: FormAnswerItem[];
  notes: string;
}

export default function ApprovalsAndTrackerPage() {
  const [applications, setApplications] = useState<ApplicationEntry[]>([]);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmationMap, setConfirmationMap] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  async function loadApps() {
    try {
      const [appsRes, resumesRes] = await Promise.all([
        apiFetch<{ applications: ApplicationEntry[] }>('/api/applications'),
        apiFetch<{ resumes: ResumeRecord[] }>('/api/resumes'),
      ]);
      setApplications(appsRes.applications);
      setResumes(resumesRes.resumes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadApps();
  }, []);

  function startEditing(app: ApplicationEntry) {
    setEditingId(app.id);
    const existingAnswers = Array.isArray(app.form_answers) ? app.form_answers : [];
    const unanswered = Array.isArray(app.unanswered_questions) ? app.unanswered_questions : [];
    const missingItems: FormAnswerItem[] = unanswered
      .filter((q) => !existingAnswers.some((a) => a.question === q))
      .map((q) => ({
        question: q,
        answer: '',
        confidence: 'needs_user_input',
        sourceEvidence: 'Candidate input required',
      }));

    setEditDraft({
      coverLetter: app.cover_letter ?? '',
      resumeId: app.resume_id ?? '',
      answers: [...existingAnswers, ...missingItems],
      notes: app.approval?.reviewer_notes ?? '',
    });
  }

  async function handleSaveEdit(appId: string) {
    if (!editDraft) return;
    setSavingEdit(true);
    setError(null);
    setNotice(null);
    try {
      const sanitizedAnswers = editDraft.answers.map((a) => ({
        question: a.question,
        answer: a.answer,
        confidence: a.answer.trim() ? ('verified' as const) : ('needs_user_input' as const),
        sourceEvidence: a.answer.trim() ? 'Candidate edited in Approval Center' : a.sourceEvidence,
      }));

      await apiFetch(`/api/applications/${appId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'edit',
          editedCoverLetter: editDraft.coverLetter,
          editedResumeId: editDraft.resumeId || undefined,
          editedAnswers: sanitizedAnswers,
          notes: editDraft.notes || 'Edited in Approval Center',
        }),
      });
      setNotice('Saved edits to cover letter, resume, and screening answers.');
      setEditingId(null);
      setEditDraft(null);
      await loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save edits.');
    } finally {
      setSavingEdit(false);
    }
  }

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
          Inspect and edit prepared cover letters, screening answers, and selected resumes before
          submission. Submitted status is only recorded upon explicit confirmation.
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
          pendingApprovals.map((app) => {
            const isEditing = editingId === app.id && editDraft !== null;
            const formAnswers = Array.isArray(app.form_answers) ? app.form_answers : [];
            const unanswered = Array.isArray(app.unanswered_questions)
              ? app.unanswered_questions
              : [];

            return (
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

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEditing(app))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {isEditing ? 'Cancel Edit' : 'Edit Package'}
                    </button>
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
                </div>

                {app.approval?.reviewer_notes && (
                  <p className="text-xs rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-slate-700">
                    Policy / Eligibility Note: {app.approval.reviewer_notes}
                  </p>
                )}

                {unanswered.length > 0 && !isEditing && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-semibold">
                      Questions needing your input ({unanswered.length}):
                    </p>
                    <ul className="mt-1 list-disc list-inside space-y-0.5">
                      {unanswered.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {isEditing && editDraft ? (
                  <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                    {resumes.length > 0 && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Selected Resume Version
                        </label>
                        <select
                          value={editDraft.resumeId}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, resumeId: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        >
                          <option value="">Default</option>
                          {resumes.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.versionName} ({r.targetCategory})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Cover Letter
                      </label>
                      <textarea
                        rows={6}
                        value={editDraft.coverLetter}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, coverLetter: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white p-3 text-xs font-sans"
                      />
                    </div>

                    {editDraft.answers.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Screening Question Answers
                        </p>
                        {editDraft.answers.map((ans, idx) => (
                          <div key={ans.question} className="space-y-1">
                            <label className="block text-xs font-medium text-slate-800">
                              {ans.question}
                            </label>
                            <textarea
                              rows={2}
                              value={ans.answer}
                              onChange={(e) => {
                                const next = [...editDraft.answers];
                                next[idx] = { ...ans, answer: e.target.value };
                                setEditDraft({ ...editDraft, answers: next });
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => handleSaveEdit(app.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingEdit ? 'Saving...' : 'Save Edits'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-1">
                        Prepared Cover Letter
                      </p>
                      <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 font-sans">
                        {app.cover_letter || '(No cover letter generated)'}
                      </pre>
                    </div>

                    {formAnswers.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Prepared Screening Answers ({formAnswers.length})
                        </p>
                        <div className="space-y-2">
                          {formAnswers.map((item) => (
                            <div
                              key={item.question}
                              className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900">
                                  {item.question}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    item.confidence === 'verified'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {item.confidence}
                                </span>
                              </div>
                              <p className="text-slate-800">
                                {item.answer || '(Needs candidate input)'}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Evidence: {item.sourceEvidence}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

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
            );
          })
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
