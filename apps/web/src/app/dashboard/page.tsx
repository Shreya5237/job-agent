'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  FileText,
  Globe,
  UserCheck,
} from 'lucide-react';
import type { ConnectorHealthReport } from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

interface OverviewResponse {
  metrics: {
    totalJobsDiscovered: number;
    relevantJobs: number;
    highMatchJobs: number;
    applicationsPrepared: number;
    applicationsSubmitted: number;
    pendingApprovals: number;
    failedApplications: number;
    interviewInvitations: number;
    rejections: number;
    offers: number;
  };
  candidateReadiness: {
    profileVerified: boolean;
    hasContactInfo: boolean;
    hasResume: boolean;
    hasParsedResume: boolean;
    hasSkills: boolean;
    resumeCount: number;
    skillsByTier: {
      professional: number;
      known: number;
      learning: number;
      theoretical: number;
    };
  };
  portals: ConnectorHealthReport[];
}

export default function DashboardOverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<OverviewResponse>('/api/dashboard/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="text-sm text-slate-500">Loading dashboard metrics...</div>;
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 flex items-start gap-3">
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Could not load dashboard overview</p>
          <p className="mt-1">{error ?? 'Ensure the Express API server is running on port 4000.'}</p>
        </div>
      </div>
    );
  }

  const { metrics, candidateReadiness, portals } = data;
  const statCards = [
    { label: 'Jobs Discovered', value: metrics.totalJobsDiscovered },
    { label: 'Relevant Jobs', value: metrics.relevantJobs },
    { label: 'High-Match Jobs (80%+)', value: metrics.highMatchJobs },
    { label: 'Applications Prepared', value: metrics.applicationsPrepared },
    { label: 'Applications Submitted', value: metrics.applicationsSubmitted },
    { label: 'Pending Approvals', value: metrics.pendingApprovals },
    { label: 'Failed Applications', value: metrics.failedApplications },
    { label: 'Interview Invitations', value: metrics.interviewInvitations },
    { label: 'Rejections', value: metrics.rejections },
    { label: 'Offers', value: metrics.offers },
  ];

  const checklist = [
    {
      done: candidateReadiness.hasResume,
      label: 'Upload at least one resume (PDF, DOCX, or DOC)',
      href: '/dashboard/resumes',
    },
    {
      done: candidateReadiness.hasParsedResume,
      label: 'Run AI resume parsing and review extracted data',
      href: '/dashboard/resumes',
    },
    {
      done: candidateReadiness.hasContactInfo && candidateReadiness.hasSkills,
      label: 'Review personal details & categorize skills by experience tier',
      href: '/dashboard/profile',
    },
    {
      done: candidateReadiness.profileVerified,
      label: 'Verify candidate profile accuracy',
      href: '/dashboard/profile',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Command Center Overview</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live database metrics, candidate profile readiness, and portal integration status.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/dashboard/resumes"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition"
          >
            <FileText className="h-4 w-4" />
            Upload Resume
          </Link>
          <Link
            href="/dashboard/profile"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <UserCheck className="h-4 w-4" />
            Review Profile
          </Link>
        </div>
      </div>

      {/* Overview Metrics */}
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Pipeline Metrics
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {statCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Candidate Readiness & Skill Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Milestone 1–2 Setup Checklist
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Complete your verified candidate profile before activating job discovery and matching.
          </p>
          <ul className="mt-4 space-y-3">
            {checklist.map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  className="flex items-center gap-3 rounded-lg border border-slate-100 p-3 hover:bg-slate-50 transition"
                >
                  {item.done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 shrink-0" />
                  )}
                  <span
                    className={`text-sm ${
                      item.done ? 'text-slate-700 font-medium' : 'text-slate-600'
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Verified Skills Inventory ({candidateReadiness.resumeCount} resume version
            {candidateReadiness.resumeCount === 1 ? '' : 's'})
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Strict separation ensures learning and theoretical skills are never misrepresented as
            professional experience.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5">
              <p className="text-xs font-medium text-emerald-800">Used Professionally</p>
              <p className="mt-1 text-xl font-bold text-emerald-950">
                {candidateReadiness.skillsByTier.professional}
              </p>
            </div>
            <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-3.5">
              <p className="text-xs font-medium text-indigo-800">Skills I Know</p>
              <p className="mt-1 text-xl font-bold text-indigo-950">
                {candidateReadiness.skillsByTier.known}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5">
              <p className="text-xs font-medium text-amber-800">Currently Learning</p>
              <p className="mt-1 text-xl font-bold text-amber-950">
                {candidateReadiness.skillsByTier.learning}
              </p>
            </div>
            <div className="rounded-lg bg-slate-100 border border-slate-200 p-3.5">
              <p className="text-xs font-medium text-slate-700">Studied Theoretically</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {candidateReadiness.skillsByTier.theoretical}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* 16 Portal Readiness Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Globe className="h-4 w-4 text-indigo-600" />
              16 Target Job Portals — Connector Readiness
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Honest live state: connector implementations are scheduled for Phase 4 after official
              API and automation policy verification.
            </p>
          </div>
          <Link
            href="/dashboard/portals"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            View all 16 →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {portals.map((p) => (
            <div
              key={p.portalId}
              className="rounded-lg border border-slate-200 p-3 flex flex-col justify-between"
            >
              <span className="text-sm font-medium text-slate-900">{p.portalName}</span>
              <span className="mt-2 inline-flex w-fit items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {p.isImplemented ? p.authStatus : 'Phase 4 · Not Implemented'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
