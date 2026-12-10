'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ParsedResumeData,
  ResumeRecord,
  SkillProficiencyTier,
} from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

export default function ResumesPage() {
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [parsingId, setParsingId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Upload form state
  const [file, setFile] = useState<File | null>(null);
  const [versionName, setVersionName] = useState('');
  const [targetCategory, setTargetCategory] = useState('general');
  const [isPrimary, setIsPrimary] = useState(true);

  // Review state for a parsed resume
  const [reviewingResumeId, setReviewingResumeId] = useState<string | null>(null);
  const [reviewDraft, setReviewDraft] = useState<ParsedResumeData | null>(null);
  const [markVerified, setMarkVerified] = useState(true);

  async function loadResumes() {
    try {
      const res = await apiFetch<{ resumes: ResumeRecord[] }>('/api/resumes');
      setResumes(res.resumes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load resumes.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadResumes();
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Select a PDF, DOCX, or DOC file first.');
      return;
    }

    setUploading(true);
    setError(null);
    setNotice(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('versionName', versionName.trim() || file.name.replace(/\.[^.]+$/, ''));
      formData.append('targetCategory', targetCategory);
      formData.append('isPrimary', String(isPrimary));

      const res = await apiFetch<{ resume: ResumeRecord }>('/api/resumes/upload', {
        method: 'POST',
        body: formData,
      });

      setResumes((prev) => [
        res.resume,
        ...prev.map((r) => (res.resume.isPrimary ? { ...r, isPrimary: false } : r)),
      ]);
      setFile(null);
      setVersionName('');
      setNotice(
        `Uploaded "${res.resume.versionName}" (${res.resume.extractedText.length} characters extracted). Click "Parse with AI" to extract structured profile data.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleParse(resumeId: string) {
    setParsingId(resumeId);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<{ resume: ResumeRecord }>(`/api/resumes/${resumeId}/parse`, {
        method: 'POST',
      });
      setResumes((prev) => prev.map((r) => (r.id === resumeId ? res.resume : r)));
      if (res.resume.parsedData) {
        setReviewingResumeId(resumeId);
        setReviewDraft(res.resume.parsedData);
      }
      setNotice('AI extraction complete. Review the extracted profile and skills below before applying.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI parsing failed.');
      await loadResumes();
    } finally {
      setParsingId(null);
    }
  }

  async function handleSetPrimary(resumeId: string) {
    setError(null);
    try {
      const res = await apiFetch<{ resume: ResumeRecord }>(`/api/resumes/${resumeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPrimary: true }),
      });
      setResumes((prev) =>
        prev.map((r) => ({ ...r, isPrimary: r.id === res.resume.id }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update primary resume.');
    }
  }

  async function handleDownload(resumeId: string) {
    setError(null);
    try {
      const res = await apiFetch<{ url: string }>(`/api/resumes/${resumeId}/download`);
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate download link.');
    }
  }

  async function handleDelete(resumeId: string) {
    setError(null);
    try {
      await apiFetch<void>(`/api/resumes/${resumeId}`, { method: 'DELETE' });
      setResumes((prev) => prev.filter((r) => r.id !== resumeId));
      if (reviewingResumeId === resumeId) {
        setReviewingResumeId(null);
        setReviewDraft(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete resume.');
    }
  }

  async function handleApplyToProfile() {
    if (!reviewingResumeId || !reviewDraft) return;
    setApplying(true);
    setError(null);
    setNotice(null);

    try {
      await apiFetch(`/api/resumes/${reviewingResumeId}/apply-to-profile`, {
        method: 'POST',
        body: JSON.stringify({
          profile: {
            fullName: reviewDraft.fullName,
            email: reviewDraft.email,
            phone: reviewDraft.phone,
            currentLocation: reviewDraft.currentLocation,
            headline: reviewDraft.headline,
            summary: reviewDraft.summary,
            graduationYear: reviewDraft.graduationYear,
            linkedinUrl: reviewDraft.linkedinUrl,
            githubUrl: reviewDraft.githubUrl,
            portfolioUrl: reviewDraft.portfolioUrl,
            education: reviewDraft.education,
            workExperience: reviewDraft.workExperience,
            internshipExperience: reviewDraft.internshipExperience,
            projects: reviewDraft.projects,
            certifications: reviewDraft.certifications,
            achievements: reviewDraft.achievements,
            profileVerified: markVerified,
          },
          skills: reviewDraft.skills.map((s) => ({
            name: s.name,
            category: s.category,
            proficiencyTier: s.proficiencyTier,
            yearsOfExperience:
              s.proficiencyTier === 'learning' || s.proficiencyTier === 'theoretical'
                ? 0
                : s.yearsOfExperience,
            evidenceNote: s.evidenceNote,
            source: 'resume',
            verified: markVerified,
          })),
        }),
      });
      setNotice('Reviewed resume data applied to your Candidate Profile and Skills.');
      setReviewingResumeId(null);
      setReviewDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply parsed data.');
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Resumes & AI Parsing Studio</h1>
        <p className="mt-1 text-sm text-slate-600">
          Maintain multiple resume versions (PDF, DOCX, DOC), extract grounded candidate data with
          OpenAI Structured Outputs, and review before updating your profile.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <Upload className="h-4 w-4 text-indigo-600" />
          Upload Resume Version
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600">
              Resume File (.pdf, .docx, .doc · max 10 MB)
            </label>
            <input
              type="file"
              accept=".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm file:mr-3 file:rounded file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-indigo-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Version Label</label>
            <input
              type="text"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="e.g. Backend SDE-1 v2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Target Role Category</label>
            <select
              value={targetCategory}
              onChange={(e) => setTargetCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="general">General Software</option>
              <option value="backend">Backend Developer</option>
              <option value="fullstack">Full Stack Developer</option>
              <option value="fresher">Fresher / GET / SDE-1</option>
              <option value="qa_support">QA / Application Support</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Set as primary default resume
          </label>

          <button
            type="submit"
            disabled={uploading || !file}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading & Extracting Text...' : 'Upload Resume'}
          </button>
        </div>
      </form>

      {/* Uploaded Resumes List */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Your Resume Versions</h2>

        {loading ? (
          <p className="text-sm text-slate-500">Loading resumes...</p>
        ) : resumes.length === 0 ? (
          <p className="text-sm text-slate-500">No resumes uploaded yet.</p>
        ) : (
          <div className="space-y-3">
            {resumes.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <span className="font-semibold text-slate-900">{r.versionName}</span>
                    {r.isPrimary && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-200">
                        <Star className="h-3 w-3 fill-indigo-600" /> Primary
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {r.targetCategory}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.parseStatus === 'parsed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.parseStatus === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {r.parseStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {r.fileName} · {(r.fileSizeBytes / 1024).toFixed(1)} KB ·{' '}
                    {r.extractedText.length} chars extracted
                  </p>
                  {r.parseError && (
                    <p className="text-xs text-rose-600">Parse error: {r.parseError}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={parsingId === r.id}
                    onClick={() => handleParse(r.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {parsingId === r.id ? 'Parsing...' : 'Parse with AI'}
                  </button>

                  {r.parsedData && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingResumeId(r.id);
                        setReviewDraft(r.parsedData);
                      }}
                      className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Review Extracted Data
                    </button>
                  )}

                  {!r.isPrimary && (
                    <button
                      type="button"
                      onClick={() => handleSetPrimary(r.id)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Set Primary
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDownload(r.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    title="Download original file"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    title="Delete resume"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Candidate Profile Review Panel for Parsed Resume */}
      {reviewDraft && reviewingResumeId && (
        <section className="rounded-xl border-2 border-indigo-300 bg-white p-6 shadow-md space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Review Extracted Resume Data
              </h2>
              <p className="text-xs text-slate-600">
                Verify all AI-extracted details and adjust skill proficiency tiers before applying
                to your Candidate Profile.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setReviewingResumeId(null);
                  setReviewDraft(null);
                }}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={applying}
                onClick={handleApplyToProfile}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {applying ? 'Applying...' : 'Apply Reviewed Data to Profile'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Full Name</label>
              <input
                type="text"
                value={reviewDraft.fullName}
                onChange={(e) =>
                  setReviewDraft({ ...reviewDraft, fullName: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Email</label>
              <input
                type="email"
                value={reviewDraft.email}
                onChange={(e) => setReviewDraft({ ...reviewDraft, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Phone</label>
              <input
                type="text"
                value={reviewDraft.phone}
                onChange={(e) => setReviewDraft({ ...reviewDraft, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Location</label>
              <input
                type="text"
                value={reviewDraft.currentLocation}
                onChange={(e) =>
                  setReviewDraft({ ...reviewDraft, currentLocation: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Graduation Year</label>
              <input
                type="number"
                value={reviewDraft.graduationYear ?? ''}
                onChange={(e) =>
                  setReviewDraft({
                    ...reviewDraft,
                    graduationYear: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Headline</label>
              <input
                type="text"
                value={reviewDraft.headline}
                onChange={(e) =>
                  setReviewDraft({ ...reviewDraft, headline: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              Extracted Skills ({reviewDraft.skills.length}) — Verify Tier Assignment
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
              {reviewDraft.skills.map((skill, idx) => (
                <div
                  key={`${skill.name}-${idx}`}
                  className="rounded-lg border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{skill.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {skill.evidenceNote || skill.category}
                    </p>
                  </div>
                  <select
                    value={skill.proficiencyTier}
                    onChange={(e) => {
                      const nextTier = e.target.value as SkillProficiencyTier;
                      setReviewDraft({
                        ...reviewDraft,
                        skills: reviewDraft.skills.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                proficiencyTier: nextTier,
                                yearsOfExperience:
                                  nextTier === 'learning' || nextTier === 'theoretical'
                                    ? 0
                                    : item.yearsOfExperience,
                              }
                            : item
                        ),
                      });
                    }}
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="professional">Professional</option>
                    <option value="known">Known</option>
                    <option value="learning">Learning</option>
                    <option value="theoretical">Theoretical</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200">
            <div>
              <span className="font-semibold">Education entries:</span>{' '}
              {reviewDraft.education.length}
            </div>
            <div>
              <span className="font-semibold">Work roles:</span>{' '}
              {reviewDraft.workExperience.length}
            </div>
            <div>
              <span className="font-semibold">Internships:</span>{' '}
              {reviewDraft.internshipExperience.length}
            </div>
            <div>
              <span className="font-semibold">Projects:</span> {reviewDraft.projects.length}
            </div>
          </div>

          {reviewDraft.extractionNotes.length > 0 && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              <p className="font-semibold mb-1">Parser Notes:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {reviewDraft.extractionNotes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={markVerified}
              onChange={(e) => setMarkVerified(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            I have reviewed these extracted facts and mark my profile as verified
          </label>
        </section>
      )}
    </div>
  );
}
