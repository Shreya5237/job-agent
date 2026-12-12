'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Sparkles } from 'lucide-react';
import type { JobRecord } from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

interface MatchEntry {
  id: string;
  job_id: string;
  overall_score: number;
  skills_score: number;
  experience_score: number;
  role_score: number;
  education_score: number;
  location_score: number;
  salary_score: number;
  matched_skills: string[];
  missing_skills: string[];
  mandatory_requirements_met: boolean;
  recommendation_reasons: string[];
  rejection_reasons: string[];
  decision_tier: string;
  job: JobRecord | null;
  application: { id: string; status: string } | null;
}

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchEntry[]>([]);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [questionsDrafts, setQuestionsDrafts] = useState<Record<string, string>>({});
  const [showQuestionsFor, setShowQuestionsFor] = useState<string | null>(null);
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadData() {
    try {
      const [mRes, jRes] = await Promise.all([
        apiFetch<{ matches: MatchEntry[] }>('/api/matches'),
        apiFetch<{ jobs: JobRecord[] }>('/api/jobs?activeOnly=true'),
      ]);
      setMatches(mRes.matches);
      setJobs(jRes.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matches.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleEvaluate(jobId: string) {
    setEvaluatingId(jobId);
    setError(null);
    try {
      await apiFetch(`/api/matches/${jobId}/evaluate`, { method: 'POST' });
      setNotice('Job evaluated using evidence-based weighted scoring.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluatingId(null);
    }
  }

  async function handlePrepareApplication(jobId: string) {
    setPreparingId(jobId);
    setError(null);
    try {
      const rawQuestions = questionsDrafts[jobId] ?? '';
      const questions = rawQuestions
        .split(/\r?\n/)
        .map((q) => q.trim())
        .filter(Boolean);
      await apiFetch('/api/applications/prepare', {
        method: 'POST',
        body: JSON.stringify({ jobId, questions }),
      });
      setNotice('Application package prepared and sent to Approval Center.');
      setShowQuestionsFor(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to prepare application.');
    } finally {
      setPreparingId(null);
    }
  }

  const matchedJobIds = new Set(matches.map((m) => m.job_id));
  const unevaluatedJobs = jobs.filter((j) => !matchedJobIds.has(j.id));
  const visibleMatches = matches.filter((m) => Number(m.overall_score) >= minScoreFilter);

  if (loading) return <div className="text-sm text-slate-500">Loading job matches...</div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Job Matches</h1>
          <p className="mt-1 text-sm text-slate-600">
            Weighted scoring (Skills 35%, Experience 20%, Role 20%, Education 10%, Location 10%,
            Salary 5%) with hard eligibility overrides.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Min Score:</label>
          <select
            value={minScoreFilter}
            onChange={(e) => setMinScoreFilter(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value={0}>All</option>
            <option value={70}>70%+ (Manual Review+)</option>
            <option value={80}>80%+ (Approval+)</option>
            <option value={90}>90%+ (Top Matches)</option>
          </select>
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

      {unevaluatedJobs.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-amber-900">
            Unevaluated Discovered Jobs ({unevaluatedJobs.length})
          </h2>
          <div className="space-y-2">
            {unevaluatedJobs.map((j) => (
              <div
                key={j.id}
                className="rounded-lg bg-white border border-amber-200 p-3 flex items-center justify-between gap-3"
              >
                <div className="text-xs">
                  <span className="font-semibold text-slate-900">{j.title}</span> ·{' '}
                  <span className="text-slate-600">{j.companyName}</span> ({j.portalName})
                </div>
                <button
                  type="button"
                  disabled={evaluatingId === j.id}
                  onClick={() => handleEvaluate(j.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {evaluatingId === j.id ? 'Scoring...' : 'Score Match'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {visibleMatches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No evaluated job matches match this filter yet.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMatches.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {m.job?.title ?? 'Job'}
                    </h3>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                      {Number(m.overall_score).toFixed(1)}% Match
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {m.decision_tier}
                    </span>
                    {m.application && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        App: {m.application.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {m.job?.companyName} · {m.job?.portalName} · {m.job?.location || 'Location N/A'} ·{' '}
                    {m.job?.salaryRaw || 'Salary N/A'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {m.job?.canonicalUrl && (
                    <a
                      href={m.job.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Original <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {!m.application && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setShowQuestionsFor(showQuestionsFor === m.job_id ? null : m.job_id)
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {showQuestionsFor === m.job_id ? 'Hide Questions' : '+ Screening Questions'}
                      </button>
                      <button
                        type="button"
                        disabled={preparingId === m.job_id}
                        onClick={() => handlePrepareApplication(m.job_id)}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        {preparingId === m.job_id ? 'Preparing...' : 'Prepare Application'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {showQuestionsFor === m.job_id && !m.application && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Optional Portal Screening Questions (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={questionsDrafts[m.job_id] ?? ''}
                    onChange={(e) =>
                      setQuestionsDrafts({ ...questionsDrafts, [m.job_id]: e.target.value })
                    }
                    placeholder={'What is your notice period?\nDescribe a backend API you built.'}
                    className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                  <p className="font-semibold text-emerald-900">
                    Matched Skills ({m.matched_skills.length})
                  </p>
                  <p className="mt-1 text-emerald-800">
                    {m.matched_skills.length > 0 ? m.matched_skills.join(', ') : 'None'}
                  </p>
                </div>
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-3">
                  <p className="font-semibold text-rose-900">
                    Missing Skills ({m.missing_skills.length})
                  </p>
                  <p className="mt-1 text-rose-800">
                    {m.missing_skills.length > 0 ? m.missing_skills.join(', ') : 'None'}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
