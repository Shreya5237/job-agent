'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Chrome,
  Copy,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { PORTAL_CATALOG, type JobRecord, type ResumeRecord } from '@job-agent/shared';
import { apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';

interface EmailConfigState {
  configured: boolean;
  tableReady: boolean;
  config: {
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    senderEmail: string;
  } | null;
}

interface ApplicationSummary {
  job_id: string;
  cover_letter: string;
  resume_id: string | null;
}

export default function CopilotAndEmailApplyPage() {
  const [emailConfig, setEmailConfig] = useState<EmailConfigState | null>(null);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [appsMap, setAppsMap] = useState<Map<string, ApplicationSummary>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // SMTP Config form
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(465);
  const [senderEmail, setSenderEmail] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const [savingSmtp, setSavingSmtp] = useState(false);

  // Send Email form
  const [selectedJobId, setSelectedJobId] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [resumeId, setResumeId] = useState('');
  const [sending, setSending] = useState(false);

  async function loadAll() {
    try {
      const [cfgRes, jobsRes, resumesRes, appsRes] = await Promise.all([
        apiFetch<EmailConfigState>('/api/email-apply/config'),
        apiFetch<{ jobs: JobRecord[] }>('/api/jobs'),
        apiFetch<{ resumes: ResumeRecord[] }>('/api/resumes'),
        apiFetch<{ applications: ApplicationSummary[] }>('/api/applications'),
      ]);
      setEmailConfig(cfgRes);
      if (cfgRes.config) {
        setSmtpHost(cfgRes.config.smtpHost);
        setSmtpPort(cfgRes.config.smtpPort);
        setSenderEmail(cfgRes.config.senderEmail);
      }
      setJobs(jobsRes.jobs);
      setResumes(resumesRes.resumes);
      const primary = resumesRes.resumes.find((r) => r.isPrimary) ?? resumesRes.resumes[0];
      if (primary && !resumeId) setResumeId(primary.id);
      setAppsMap(new Map(appsRes.applications.map((a) => [a.job_id, a])));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Copilot & Email Apply.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleCopySessionToken() {
    setError(null);
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setError('No active session token found. Sign in again.');
      return;
    }
    await navigator.clipboard.writeText(session.access_token);
    setNotice('Copied your session token. Paste it into the Chrome Extension popup.');
  }

  function handleSelectJob(jobId: string) {
    setSelectedJobId(jobId);
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    setSubject(`Application for ${job.title} at ${job.companyName}`);
    const existingApp = appsMap.get(jobId);
    if (existingApp?.cover_letter) {
      setBodyText(existingApp.cover_letter);
    }
    if (existingApp?.resume_id) {
      setResumeId(existingApp.resume_id);
    }
  }

  async function handleSaveSmtp(e: React.FormEvent) {
    e.preventDefault();
    setSavingSmtp(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/email-apply/config', {
        method: 'PUT',
        body: JSON.stringify({
          smtpHost,
          smtpPort,
          smtpSecure: smtpPort === 465,
          senderEmail,
          appPassword,
        }),
      });
      setAppPassword('');
      setNotice('Saved encrypted Gmail / SMTP credentials.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SMTP config.');
    } finally {
      setSavingSmtp(false);
    }
  }

  async function handleSendEmail(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        toEmail,
        subject,
        bodyText,
        jobId: selectedJobId || undefined,
        resumeId: resumeId || undefined,
      };
      if (!emailConfig?.configured && senderEmail && appPassword) {
        payload.smtpConfig = {
          smtpHost,
          smtpPort,
          smtpSecure: smtpPort === 465,
          senderEmail,
          appPassword,
        };
      }
      const res = await apiFetch<{ sent: boolean; messageId: string }>('/api/email-apply/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice(`Application email sent successfully (Message ID: ${res.messageId}).`);
      setToEmail('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send application email.');
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="text-sm text-slate-500">Loading Extension & Email Apply...</div>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Chrome Extension Copilot & Direct Email Apply
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Use your active Chrome browser sessions across all 16 job portals (no portal passwords
          stored), or send tailored resume applications directly from your Gmail/SMTP account.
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

      {/* Chrome Extension Setup */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Chrome className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                16-Portal Chrome Extension (Session Piggybacking)
              </h2>
              <p className="text-xs text-slate-500">
                Scans job listings, extracts screening questions, autofills forms from your
                verified profile & AI answers, and logs submissions back here.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopySessionToken}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 shrink-0"
          >
            <Copy className="h-3.5 w-3.5" /> Copy Extension Token
          </button>
        </div>

        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 bg-slate-50 rounded-lg border border-slate-200 p-4">
          <li>
            Open <code>chrome://extensions</code> in Chrome and enable <strong>Developer mode</strong>.
          </li>
          <li>
            Click <strong>Load unpacked</strong> and select the <code>apps/extension</code> folder
            inside your project.
          </li>
          <li>
            Stay logged into any of the 16 job portals below in Chrome, click the{' '}
            <strong>Job Agent Copilot</strong> extension icon, and click{' '}
            <strong>Sync from Dashboard Tab</strong> (or paste the token copied above).
          </li>
        </ol>

        <div className="flex flex-wrap gap-1.5">
          {PORTAL_CATALOG.map((p) => (
            <span
              key={p.id}
              className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800"
            >
              {p.displayName}
            </span>
          ))}
        </div>
      </section>

      {/* Email Apply Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveSmtp}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Mail className="h-4 w-4 text-indigo-600" />
              Gmail / SMTP Sender Settings
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                emailConfig?.configured
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {emailConfig?.configured ? 'Saved (Encrypted)' : 'Not Saved'}
            </span>
          </div>

          {emailConfig && !emailConfig.tableReady && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                To save your encrypted App Password in Supabase, run{' '}
                <code>database/migrations/0002_email_apply.sql</code> in Supabase SQL Editor. Or
                fill your Gmail &amp; App Password here to send immediately without saving.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700">SMTP Host</label>
              <input
                type="text"
                required
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">SMTP Port</label>
              <input
                type="number"
                required
                value={smtpPort}
                onChange={(e) => setSmtpPort(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Your Gmail / Email</label>
              <input
                type="email"
                required
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">
                Gmail App Password
              </label>
              <input
                type="password"
                value={appPassword}
                onChange={(e) => setAppPassword(e.target.value)}
                placeholder={emailConfig?.configured ? '•••••••• (already saved)' : '16-char App Password'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSmtp || !appPassword || !emailConfig?.tableReady}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {savingSmtp ? 'Saving...' : 'Save Encrypted SMTP Config'}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleSendEmail}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Send className="h-4 w-4 text-indigo-600" />
            Send Direct Job Application Email
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700">
                Link to Discovered Job (optional)
              </label>
              <select
                value={selectedJobId}
                onChange={(e) => handleSelectJob(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value="">Cold outreach / Custom</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} — {j.companyName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Attach Resume</label>
              <select
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value="">No attachment</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.versionName} ({r.fileName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700">Recruiter / HR Email</label>
            <input
              type="email"
              required
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="careers@company.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700">Email Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Application for Software Engineer - Your Name"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700">Cover Letter / Message</label>
            <textarea
              required
              minLength={20}
              rows={5}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Paste or tailor your AI cover letter..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending...' : 'Send Email & Log Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
