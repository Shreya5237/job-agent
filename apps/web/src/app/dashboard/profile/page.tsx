'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  CandidateProfile,
  CandidateSkill,
  CertificationEntry,
  EducationEntry,
  ExperienceEntry,
  ProjectEntry,
  SkillCategory,
  SkillProficiencyTier,
} from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

interface ProfileResponse {
  profile: CandidateProfile;
  skills: CandidateSkill[];
}

const TIER_META: Array<{
  tier: SkillProficiencyTier;
  title: string;
  description: string;
  badgeClass: string;
  allowYears: boolean;
}> = [
  {
    tier: 'professional',
    title: 'Skills Used Professionally',
    description: 'Used in paid jobs or internships. Include conservative years of experience.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    allowYears: true,
  },
  {
    tier: 'known',
    title: 'Skills I Know',
    description: 'Applied in personal or academic projects without full-time work history.',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    allowYears: true,
  },
  {
    tier: 'learning',
    title: 'Currently Learning',
    description: 'In progress. Never represented as professional experience (years locked to 0).',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    allowYears: false,
  },
  {
    tier: 'theoretical',
    title: 'Studied Theoretically',
    description: 'Coursework or conceptual knowledge only (years locked to 0).',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    allowYears: false,
  },
];

const SKILL_CATEGORY_OPTIONS: Array<{ value: SkillCategory; label: string }> = [
  { value: 'programming_language', label: 'Programming Language' },
  { value: 'framework', label: 'Framework / Library' },
  { value: 'database', label: 'Database' },
  { value: 'tool', label: 'Dev Tool' },
  { value: 'cloud_devops', label: 'Cloud & DevOps' },
  { value: 'domain', label: 'Domain' },
  { value: 'soft_skill', label: 'Soft Skill' },
  { value: 'other', label: 'Other' },
];

export default function CandidateProfilePage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [skills, setSkills] = useState<CandidateSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Quick-add skill state
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState<SkillCategory>('programming_language');
  const [newSkillTier, setNewSkillTier] = useState<SkillProficiencyTier>('known');
  const [newSkillYears, setNewSkillYears] = useState<number>(0);
  const [newSkillNote, setNewSkillNote] = useState('');
  const [newAchievement, setNewAchievement] = useState('');

  useEffect(() => {
    apiFetch<ProfileResponse>('/api/profile')
      .then((res) => {
        setProfile(res.profile);
        setSkills(res.skills);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load profile.'))
      .finally(() => setLoading(false));
  }, []);

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      const sanitizedSkills = skills.map((s) => ({
        name: s.name,
        category: s.category,
        proficiencyTier: s.proficiencyTier,
        yearsOfExperience:
          s.proficiencyTier === 'learning' || s.proficiencyTier === 'theoretical'
            ? 0
            : s.yearsOfExperience,
        evidenceNote: s.evidenceNote,
        source: s.source,
        verified: s.verified,
      }));

      const [profileRes, skillsRes] = await Promise.all([
        apiFetch<{ profile: CandidateProfile }>('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({
            fullName: profile.fullName,
            email: profile.email,
            phone: profile.phone,
            currentLocation: profile.currentLocation,
            headline: profile.headline,
            summary: profile.summary,
            graduationYear: profile.graduationYear,
            linkedinUrl: profile.linkedinUrl,
            githubUrl: profile.githubUrl,
            portfolioUrl: profile.portfolioUrl,
            education: profile.education,
            workExperience: profile.workExperience,
            internshipExperience: profile.internshipExperience,
            projects: profile.projects,
            certifications: profile.certifications,
            achievements: profile.achievements,
            profileVerified: profile.profileVerified,
          }),
        }),
        apiFetch<{ skills: CandidateSkill[] }>('/api/profile/skills', {
          method: 'PUT',
          body: JSON.stringify({ skills: sanitizedSkills }),
        }),
      ]);

      setProfile(profileRes.profile);
      setSkills(skillsRes.skills);
      setSavedNotice('Candidate profile and skills saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  function addSkill() {
    const trimmed = newSkillName.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLowerCase().replace(/\s+/g, ' ');
    if (skills.some((s) => s.normalizedName === normalized)) {
      setError(`Skill "${trimmed}" already exists in your inventory.`);
      return;
    }

    const lockedZero = newSkillTier === 'learning' || newSkillTier === 'theoretical';
    setSkills((prev) => [
      ...prev,
      {
        name: trimmed,
        normalizedName: normalized,
        category: newSkillCategory,
        proficiencyTier: newSkillTier,
        yearsOfExperience: lockedZero ? 0 : Math.max(0, newSkillYears),
        evidenceNote: newSkillNote.trim(),
        source: 'manual',
        verified: true,
      },
    ]);
    setNewSkillName('');
    setNewSkillYears(0);
    setNewSkillNote('');
    setError(null);
  }

  function updateSkillTier(normalizedName: string, nextTier: SkillProficiencyTier) {
    setSkills((prev) =>
      prev.map((s) =>
        s.normalizedName === normalizedName
          ? {
              ...s,
              proficiencyTier: nextTier,
              yearsOfExperience:
                nextTier === 'learning' || nextTier === 'theoretical' ? 0 : s.yearsOfExperience,
            }
          : s
      )
    );
  }

  if (loading) return <div className="text-sm text-slate-500">Loading candidate profile...</div>;
  if (!profile) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error ?? 'Profile could not be loaded.'}
      </div>
    );
  }

  const updateExperienceList = (
    field: 'workExperience' | 'internshipExperience',
    index: number,
    patch: Partial<ExperienceEntry>
  ) => {
    setProfile({
      ...profile,
      [field]: profile[field].map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    });
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Candidate Profile & Skills</h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify and refine your extracted resume facts. AI applications will only use
            information verified here.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Profile & Skills'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Personal Details */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Personal & Contact Details</h2>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={profile.profileVerified}
              onChange={(e) =>
                setProfile({ ...profile, profileVerified: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Profile Verified by Me</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">Full Name</label>
            <input
              type="text"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Email</label>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Phone</label>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Current Location</label>
            <input
              type="text"
              value={profile.currentLocation}
              onChange={(e) => setProfile({ ...profile, currentLocation: e.target.value })}
              placeholder="Bengaluru, India"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Graduation Year</label>
            <input
              type="number"
              min={1970}
              max={2040}
              value={profile.graduationYear ?? ''}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  graduationYear: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Headline</label>
            <input
              type="text"
              value={profile.headline}
              onChange={(e) => setProfile({ ...profile, headline: e.target.value })}
              placeholder="Backend & Full-Stack Software Engineer"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">LinkedIn URL</label>
            <input
              type="text"
              value={profile.linkedinUrl}
              onChange={(e) => setProfile({ ...profile, linkedinUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">GitHub URL</label>
            <input
              type="text"
              value={profile.githubUrl}
              onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Portfolio URL</label>
            <input
              type="text"
              value={profile.portfolioUrl}
              onChange={(e) => setProfile({ ...profile, portfolioUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">Professional Summary</label>
          <textarea
            rows={3}
            value={profile.summary}
            onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </section>

      {/* Skills Matrix with Strict Proficiency Tiers */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Skills & Competency Boundaries
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Maintaining strict separation between professional, known, learning, and theoretical
            skills prevents false claims in AI-generated application answers.
          </p>
        </div>

        {/* Add Skill Bar */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600">Skill Name</label>
            <input
              type="text"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="e.g. TypeScript, PostgreSQL, Kubernetes"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Category</label>
            <select
              value={newSkillCategory}
              onChange={(e) => setNewSkillCategory(e.target.value as SkillCategory)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              {SKILL_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Tier</label>
            <select
              value={newSkillTier}
              onChange={(e) => {
                const next = e.target.value as SkillProficiencyTier;
                setNewSkillTier(next);
                if (next === 'learning' || next === 'theoretical') setNewSkillYears(0);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            >
              <option value="professional">Used Professionally</option>
              <option value="known">Skills I Know</option>
              <option value="learning">Currently Learning</option>
              <option value="theoretical">Studied Theoretically</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Years</label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={40}
              disabled={newSkillTier === 'learning' || newSkillTier === 'theoretical'}
              value={newSkillTier === 'learning' || newSkillTier === 'theoretical' ? 0 : newSkillYears}
              onChange={(e) => setNewSkillYears(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={addSkill}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Skill
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TIER_META.map((meta) => {
            const tierSkills = skills.filter((s) => s.proficiencyTier === meta.tier);
            return (
              <div key={meta.tier} className={`rounded-xl border p-4 ${meta.badgeClass}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">{meta.title}</h3>
                  <span className="text-xs font-bold">{tierSkills.length}</span>
                </div>
                <p className="mt-0.5 text-xs opacity-80">{meta.description}</p>

                <div className="mt-3 space-y-2">
                  {tierSkills.length === 0 ? (
                    <p className="text-xs italic opacity-70">No skills in this tier yet.</p>
                  ) : (
                    tierSkills.map((skill) => (
                      <div
                        key={skill.normalizedName}
                        className="rounded-lg bg-white/90 border border-slate-200 px-3 py-2 text-slate-900 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-semibold">{skill.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {skill.category.replace('_', ' ')}
                            {skill.evidenceNote ? ` · ${skill.evidenceNote}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={skill.proficiencyTier}
                            onChange={(e) =>
                              updateSkillTier(
                                skill.normalizedName,
                                e.target.value as SkillProficiencyTier
                              )
                            }
                            className="rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                          >
                            <option value="professional">Professional</option>
                            <option value="known">Known</option>
                            <option value="learning">Learning</option>
                            <option value="theoretical">Theoretical</option>
                          </select>
                          {meta.allowYears && (
                            <input
                              type="number"
                              min={0}
                              max={40}
                              step={0.5}
                              value={skill.yearsOfExperience}
                              onChange={(e) =>
                                setSkills((prev) =>
                                  prev.map((s) =>
                                    s.normalizedName === skill.normalizedName
                                      ? { ...s, yearsOfExperience: Number(e.target.value) }
                                      : s
                                  )
                                )
                              }
                              className="w-14 rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                              title="Years of experience"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setSkills((prev) =>
                                prev.filter((s) => s.normalizedName !== skill.normalizedName)
                              )
                            }
                            className="text-rose-600 hover:text-rose-800 p-1"
                            title="Remove skill"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Education */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Education</h2>
          <button
            type="button"
            onClick={() =>
              setProfile({
                ...profile,
                education: [
                  ...profile.education,
                  {
                    institution: '',
                    degree: '',
                    fieldOfStudy: '',
                    startYear: null,
                    endYear: null,
                    gradeOrCgpa: '',
                    highlights: [],
                  } satisfies EducationEntry,
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Education
          </button>
        </div>

        {profile.education.length === 0 ? (
          <p className="text-xs text-slate-500">No education entries added yet.</p>
        ) : (
          <div className="space-y-4">
            {profile.education.map((edu, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  placeholder="Institution"
                  value={edu.institution}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[idx] = { ...edu, institution: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Degree (e.g. B.Tech)"
                  value={edu.degree}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[idx] = { ...edu, degree: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Field of Study"
                  value={edu.fieldOfStudy}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[idx] = { ...edu, fieldOfStudy: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="number"
                  placeholder="Start Year"
                  value={edu.startYear ?? ''}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[idx] = {
                      ...edu,
                      startYear: e.target.value ? Number(e.target.value) : null,
                    };
                    setProfile({ ...profile, education: next });
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="number"
                  placeholder="End Year"
                  value={edu.endYear ?? ''}
                  onChange={(e) => {
                    const next = [...profile.education];
                    next[idx] = {
                      ...edu,
                      endYear: e.target.value ? Number(e.target.value) : null,
                    };
                    setProfile({ ...profile, education: next });
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Grade / CGPA"
                    value={edu.gradeOrCgpa}
                    onChange={(e) => {
                      const next = [...profile.education];
                      next[idx] = { ...edu, gradeOrCgpa: e.target.value };
                      setProfile({ ...profile, education: next });
                    }}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setProfile({
                        ...profile,
                        education: profile.education.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-rose-600 hover:text-rose-800 px-2"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Work & Internship Experience */}
      {(['workExperience', 'internshipExperience'] as const).map((field) => {
        const isInternship = field === 'internshipExperience';
        return (
          <section
            key={field}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {isInternship ? 'Internship Experience' : 'Work Experience'}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    [field]: [
                      ...profile[field],
                      {
                        company: '',
                        title: '',
                        location: '',
                        startDate: '',
                        endDate: '',
                        isCurrent: false,
                        description: '',
                        technologiesUsed: [],
                        achievements: [],
                      } satisfies ExperienceEntry,
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add {isInternship ? 'Internship' : 'Experience'}
              </button>
            </div>

            {profile[field].length === 0 ? (
              <p className="text-xs text-slate-500">
                No {isInternship ? 'internship' : 'work'} experience entries yet.
              </p>
            ) : (
              <div className="space-y-4">
                {profile[field].map((exp, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="text"
                        placeholder="Company"
                        value={exp.company}
                        onChange={(e) =>
                          updateExperienceList(field, idx, { company: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Role Title"
                        value={exp.title}
                        onChange={(e) =>
                          updateExperienceList(field, idx, { title: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Start Date (e.g. Jan 2024)"
                        value={exp.startDate}
                        onChange={(e) =>
                          updateExperienceList(field, idx, { startDate: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="End Date / Present"
                          value={exp.endDate}
                          onChange={(e) =>
                            updateExperienceList(field, idx, { endDate: e.target.value })
                          }
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setProfile({
                              ...profile,
                              [field]: profile[field].filter((_, i) => i !== idx),
                            })
                          }
                          className="text-rose-600 hover:text-rose-800 px-2"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Responsibilities & measurable impact..."
                      value={exp.description}
                      onChange={(e) =>
                        updateExperienceList(field, idx, { description: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}

      {/* Projects, Certifications, Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Projects</h2>
            <button
              type="button"
              onClick={() =>
                setProfile({
                  ...profile,
                  projects: [
                    ...profile.projects,
                    {
                      name: '',
                      role: '',
                      description: '',
                      technologiesUsed: [],
                      url: '',
                      highlights: [],
                    } satisfies ProjectEntry,
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> Add Project
            </button>
          </div>
          {profile.projects.map((proj, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 p-3 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Project Name"
                  value={proj.name}
                  onChange={(e) => {
                    const next = [...profile.projects];
                    next[idx] = { ...proj, name: e.target.value };
                    setProfile({ ...profile, projects: next });
                  }}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      projects: profile.projects.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-rose-600 px-2"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={2}
                placeholder="Project summary & tech stack"
                value={proj.description}
                onChange={(e) => {
                  const next = [...profile.projects];
                  next[idx] = { ...proj, description: e.target.value };
                  setProfile({ ...profile, projects: next });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Certifications & Achievements</h2>
            <button
              type="button"
              onClick={() =>
                setProfile({
                  ...profile,
                  certifications: [
                    ...profile.certifications,
                    {
                      name: '',
                      issuer: '',
                      issueDate: '',
                      expiryDate: '',
                      credentialId: '',
                    } satisfies CertificationEntry,
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> Add Cert
            </button>
          </div>
          {profile.certifications.map((cert, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 p-3 flex gap-2">
              <input
                type="text"
                placeholder="Certification Name"
                value={cert.name}
                onChange={(e) => {
                  const next = [...profile.certifications];
                  next[idx] = { ...cert, name: e.target.value };
                  setProfile({ ...profile, certifications: next });
                }}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <input
                type="text"
                placeholder="Issuer"
                value={cert.issuer}
                onChange={(e) => {
                  const next = [...profile.certifications];
                  next[idx] = { ...cert, issuer: e.target.value };
                  setProfile({ ...profile, certifications: next });
                }}
                className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    certifications: profile.certifications.filter((_, i) => i !== idx),
                  })
                }
                className="text-rose-600 px-1"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <p className="text-xs font-medium text-slate-600">Achievements</p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add achievement..."
                value={newAchievement}
                onChange={(e) => setNewAchievement(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newAchievement.trim()) return;
                  setProfile({
                    ...profile,
                    achievements: [...profile.achievements, newAchievement.trim()],
                  });
                  setNewAchievement('');
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Add
              </button>
            </div>
            <ul className="space-y-1">
              {profile.achievements.map((ach, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span>{ach}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setProfile({
                        ...profile,
                        achievements: profile.achievements.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </form>
  );
}
