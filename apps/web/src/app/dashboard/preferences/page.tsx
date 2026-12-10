'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, Save, X } from 'lucide-react';
import type {
  EmploymentType,
  InternshipOrFulltime,
  JobPreferences,
  StartupOrEstablished,
  WorkMode,
} from '@job-agent/shared';
import { apiFetch } from '@/lib/api';

const SUGGESTED_ROLES = [
  'Software Development Engineer I',
  'Associate Software Engineer',
  'Junior Software Developer',
  'Java Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Graduate Engineer Trainee',
  'Application Support Engineer',
  'QA Engineer',
];

const COMPANY_SIZE_OPTIONS = ['1-10', '11-50', '51-200', '201-1000', '1000+'];

function TagInput({
  label,
  values,
  placeholder,
  suggestions,
  onChange,
}: {
  label: string;
  values: string[];
  placeholder: string;
  suggestions?: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  function addItem(val: string) {
    const trimmed = val.trim();
    if (!trimmed) return;
    if (values.some((v) => v.toLowerCase() === trimmed.toLowerCase())) return;
    onChange([...values, trimmed]);
    setDraft('');
  }

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-700">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem(draft);
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={() => addItem(draft)}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>

      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span
              key={v}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-medium text-indigo-800"
            >
              {v}
              <button
                type="button"
                onClick={() => onChange(values.filter((item) => item !== v))}
                className="text-indigo-500 hover:text-indigo-800"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {suggestions && suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          <span className="text-[11px] text-slate-400 self-center">Quick add:</span>
          {suggestions
            .filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()))
            .map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addItem(s)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
              >
                + {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

export default function PreferencesPage() {
  const [prefs, setPrefs] = useState<JobPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ preferences: JobPreferences }>('/api/preferences')
      .then((res) => setPrefs(res.preferences))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load preferences.'))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<{ preferences: JobPreferences }>('/api/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          targetRoles: prefs.targetRoles,
          targetIndustries: prefs.targetIndustries,
          preferredCompanies: prefs.preferredCompanies,
          preferredLocations: prefs.preferredLocations,
          workModes: prefs.workModes,
          minSalaryInr: prefs.minSalaryInr,
          expectedSalaryInr: prefs.expectedSalaryInr,
          maxExperienceYears: prefs.maxExperienceYears,
          employmentTypes: prefs.employmentTypes,
          internshipOrFulltime: prefs.internshipOrFulltime,
          noticePeriodDays: prefs.noticePeriodDays,
          companySizes: prefs.companySizes,
          startupOrEstablished: prefs.startupOrEstablished,
          autoApplyMinScore: prefs.autoApplyMinScore,
          approvalMinScore: prefs.approvalMinScore,
          manualReviewMinScore: prefs.manualReviewMinScore,
          dailyAutoApplyLimit: prefs.dailyAutoApplyLimit,
        }),
      });
      setPrefs(res.preferences);
      setNotice('Job preferences and decision thresholds saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  }

  function toggleArrayItem<T extends string>(arr: T[], item: T): T[] {
    return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
  }

  if (loading) return <div className="text-sm text-slate-500">Loading job preferences...</div>;
  if (!prefs) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error ?? 'Could not load preferences.'}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Job Preference Engine</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure target roles, work modes, compensation, experience caps, and autonomous
            matching thresholds.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Preferences'}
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

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <TagInput
          label="Target Job Titles (Multiple Simultaneous Roles Supported)"
          values={prefs.targetRoles}
          placeholder="Add any target role and press Enter..."
          suggestions={SUGGESTED_ROLES}
          onChange={(targetRoles) => setPrefs({ ...prefs, targetRoles })}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <TagInput
            label="Target Industries"
            values={prefs.targetIndustries}
            placeholder="e.g. FinTech, SaaS, Developer Tools"
            onChange={(targetIndustries) => setPrefs({ ...prefs, targetIndustries })}
          />
          <TagInput
            label="Preferred Companies"
            values={prefs.preferredCompanies}
            placeholder="e.g. Atlassian, Razorpay, Zerodha"
            onChange={(preferredCompanies) => setPrefs({ ...prefs, preferredCompanies })}
          />
        </div>

        <TagInput
          label="Preferred Locations"
          values={prefs.preferredLocations}
          placeholder="e.g. Bengaluru, Hyderabad, Pune, Remote"
          onChange={(preferredLocations) => setPrefs({ ...prefs, preferredLocations })}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <h2 className="text-base font-semibold text-slate-900">
          Work Mode, Compensation & Experience Constraints
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Work Modes</p>
            <div className="flex flex-wrap gap-2">
              {(['remote', 'hybrid', 'onsite'] as WorkMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    setPrefs({
                      ...prefs,
                      workModes: toggleArrayItem(prefs.workModes, mode),
                    })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    prefs.workModes.includes(mode)
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Employment Types</p>
            <div className="flex flex-wrap gap-2">
              {(['full_time', 'internship', 'contract', 'part_time'] as EmploymentType[]).map(
                (type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      setPrefs({
                        ...prefs,
                        employmentTypes: toggleArrayItem(prefs.employmentTypes, type),
                      })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      prefs.employmentTypes.includes(type)
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-300 text-slate-600'
                    }`}
                  >
                    {type.replace('_', ' ')}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Min Salary (INR / yr)
            </label>
            <input
              type="number"
              min={0}
              value={prefs.minSalaryInr ?? ''}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  minSalaryInr: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="600000"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Expected Salary (INR / yr)
            </label>
            <input
              type="number"
              min={0}
              value={prefs.expectedSalaryInr ?? ''}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  expectedSalaryInr: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="1000000"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Max Required Exp (Years)
            </label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={prefs.maxExperienceYears ?? ''}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  maxExperienceYears: e.target.value ? Number(e.target.value) : null,
                })
              }
              placeholder="2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Notice Period (Days)</label>
            <input
              type="number"
              min={0}
              max={365}
              value={prefs.noticePeriodDays}
              onChange={(e) =>
                setPrefs({ ...prefs, noticePeriodDays: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Internship vs Full-Time
            </label>
            <select
              value={prefs.internshipOrFulltime}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  internshipOrFulltime: e.target.value as InternshipOrFulltime,
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="full_time">Full-Time</option>
              <option value="internship">Internship</option>
              <option value="both">Both</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Preferred Company Sizes</p>
            <div className="flex flex-wrap gap-2">
              {COMPANY_SIZE_OPTIONS.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() =>
                    setPrefs({
                      ...prefs,
                      companySizes: toggleArrayItem(prefs.companySizes, size),
                    })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    prefs.companySizes.includes(size)
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Startup vs Established Preference
            </label>
            <select
              value={prefs.startupOrEstablished}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  startupOrEstablished: e.target.value as StartupOrEstablished,
                })
              }
              className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="any">Any</option>
              <option value="startup">Startups</option>
              <option value="established">Established Companies</option>
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          AI Decision Thresholds & Daily Safety Limits
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Auto-Apply Eligibility (Min %)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={prefs.autoApplyMinScore}
              onChange={(e) =>
                setPrefs({ ...prefs, autoApplyMinScore: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Approval Required (Min %)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={prefs.approvalMinScore}
              onChange={(e) =>
                setPrefs({ ...prefs, approvalMinScore: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Manual Review (Min %)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={prefs.manualReviewMinScore}
              onChange={(e) =>
                setPrefs({ ...prefs, manualReviewMinScore: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Daily Auto-Apply Cap
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={prefs.dailyAutoApplyLimit}
              onChange={(e) =>
                setPrefs({ ...prefs, dailyAutoApplyLimit: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
