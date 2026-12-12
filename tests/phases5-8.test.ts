import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { evaluateJobMatch, selectBestResume } from '@job-agent/ai';
import {
  canTransitionApplicationStatus,
  evaluateSubmissionEligibility,
} from '@job-agent/automation';
import type {
  CandidateProfile,
  CandidateSkill,
  JobPreferences,
  JobRecord,
  ResumeRecord,
} from '@job-agent/shared';
import { createApp } from '../apps/api/src/app.js';
import type { AppDependencies } from '../apps/api/src/types/deps.js';

describe('Phases 5-7: Matching, Resume Selection & Hybrid Safety Policies', () => {
  const sampleProfile: CandidateProfile = {
    id: 'prof-1',
    userId: 'u-1',
    fullName: 'Kiran Patel',
    email: 'kiran@example.com',
    phone: '9999999999',
    currentLocation: 'Bengaluru, India',
    headline: 'Backend Developer',
    summary: 'Java & TypeScript backend developer.',
    graduationYear: 2024,
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    education: [
      {
        institution: 'NIT',
        degree: 'B.Tech',
        fieldOfStudy: 'CS',
        startYear: 2020,
        endYear: 2024,
        gradeOrCgpa: '8.5',
        highlights: [],
      },
    ],
    workExperience: [],
    internshipExperience: [
      {
        company: 'FinCorp',
        title: 'Backend Intern',
        location: 'Bengaluru',
        startDate: 'Jan 2024',
        endDate: 'Jun 2024',
        isCurrent: false,
        description: 'Built Java APIs',
        technologiesUsed: ['Java', 'PostgreSQL'],
        achievements: [],
      },
    ],
    projects: [],
    certifications: [],
    achievements: [],
    profileVerified: true,
    createdAt: '',
    updatedAt: '',
  };

  const sampleSkills: CandidateSkill[] = [
    {
      name: 'Java',
      normalizedName: 'java',
      category: 'programming_language',
      proficiencyTier: 'professional',
      yearsOfExperience: 0.5,
      evidenceNote: 'FinCorp internship',
      source: 'resume',
      verified: true,
    },
    {
      name: 'PostgreSQL',
      normalizedName: 'postgresql',
      category: 'database',
      proficiencyTier: 'known',
      yearsOfExperience: 0,
      evidenceNote: 'Projects',
      source: 'resume',
      verified: true,
    },
    {
      name: 'Kubernetes',
      normalizedName: 'kubernetes',
      category: 'cloud_devops',
      proficiencyTier: 'learning',
      yearsOfExperience: 0,
      evidenceNote: 'Currently learning',
      source: 'manual',
      verified: true,
    },
  ];

  const samplePrefs: JobPreferences = {
    id: 'pref-1',
    userId: 'u-1',
    targetRoles: ['Backend Developer', 'Software Development Engineer I'],
    targetIndustries: ['FinTech'],
    preferredCompanies: [],
    preferredLocations: ['Bengaluru'],
    workModes: ['hybrid', 'remote'],
    minSalaryInr: 600000,
    expectedSalaryInr: 1000000,
    maxExperienceYears: 2,
    employmentTypes: ['full_time'],
    internshipOrFulltime: 'full_time',
    noticePeriodDays: 15,
    companySizes: ['51-200'],
    startupOrEstablished: 'any',
    autoApplyMinScore: 90,
    approvalMinScore: 80,
    manualReviewMinScore: 70,
    dailyAutoApplyLimit: 10,
    createdAt: '',
    updatedAt: '',
  };

  const sampleJob: JobRecord = {
    id: 'job-1',
    userId: 'u-1',
    portalName: 'linkedin',
    portalJobId: 'li-1',
    canonicalUrl: 'https://linkedin.com/jobs/view/1',
    urlHash: 'hash-1',
    title: 'Backend Developer',
    normalizedTitle: 'backend developer',
    companyName: 'PayTech',
    normalizedCompany: 'paytech',
    location: 'Bengaluru',
    workMode: 'hybrid',
    salaryMin: 800000,
    salaryMax: 1200000,
    salaryCurrency: 'INR',
    salaryRaw: '8-12 LPA',
    experienceMinYears: 0,
    experienceMaxYears: 2,
    mandatoryQualifications: ['B.Tech CS'],
    preferredSkills: ['Kubernetes'],
    requiredSkills: ['Java', 'PostgreSQL'],
    descriptionRaw: 'Looking for Backend Developer with Java, PostgreSQL, and optional Kubernetes.',
    descriptionHash: 'dhash-1',
    postedAt: null,
    expiresAt: null,
    isActive: true,
    discoveredAt: '',
    lastCheckedAt: '',
    createdAt: '',
    updatedAt: '',
  };

  it('scores matches using verified skills only and never elevates learning skills as experience', () => {
    const evalRes = evaluateJobMatch({
      profile: sampleProfile,
      skills: sampleSkills,
      preferences: samplePrefs,
      job: sampleJob,
      portalAutoSubmitPermitted: false,
    });

    expect(evalRes.matchedSkills).toEqual(['Java', 'PostgreSQL']);
    expect(evalRes.learningOnlyMatches).toEqual(['Kubernetes']);
    expect(evalRes.missingSkills).toContain('Kubernetes');
    expect(evalRes.overallScore).toBeGreaterThanOrEqual(80);
    // Even if score is high, LinkedIn manual-handoff policy prevents auto_eligible
    expect(evalRes.decisionTier).toBe('approval_required');
  });

  it('selects the resume version best aligned to job requirements', () => {
    const resumes: ResumeRecord[] = [
      {
        id: 'r-1',
        userId: 'u-1',
        versionName: 'Frontend React Resume',
        targetCategory: 'frontend',
        fileName: 'fe.pdf',
        filePath: 'u-1/fe.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1000,
        fileHash: 'h1',
        extractedText: 'React TypeScript CSS Tailwind UI Engineer',
        parsedData: null,
        parseStatus: 'parsed',
        parseError: null,
        parsedAt: null,
        isPrimary: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'r-2',
        userId: 'u-1',
        versionName: 'Backend Java Resume',
        targetCategory: 'backend',
        fileName: 'be.pdf',
        filePath: 'u-1/be.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1000,
        fileHash: 'h2',
        extractedText: 'Backend Developer Java Spring Boot PostgreSQL REST APIs',
        parsedData: null,
        parseStatus: 'parsed',
        parseError: null,
        parsedAt: null,
        isPrimary: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const selection = selectBestResume(resumes, sampleJob);
    expect(selection.selectedResume.id).toBe('r-2');
  });

  it('blocks automatic submission when portal is manual-handoff or legal consent is required', () => {
    const decision = evaluateSubmissionEligibility({
      portalId: 'linkedin',
      job: { isActive: true },
      overallScore: 95,
      autoApplyMinScore: 90,
      mandatoryRequirementsMet: true,
      hasSelectedResume: true,
      unansweredQuestionsCount: 0,
      duplicateApplicationExists: false,
      dailyAutoSubmittedCount: 0,
      dailyAutoApplyLimit: 10,
      containsLegalOrSensitiveConsent: true,
    });

    expect(decision.eligibleForAutoSubmit).toBe(false);
    expect(decision.mode).toBe('manual_handoff');
    expect(decision.reasons.length).toBeGreaterThanOrEqual(2);
  });

  it('enforces valid application lifecycle state transitions', () => {
    expect(canTransitionApplicationStatus('awaiting_approval', 'submitted')).toBe(true);
    expect(canTransitionApplicationStatus('rejected', 'submitted')).toBe(false);
    expect(canTransitionApplicationStatus('submitted', 'interview')).toBe(true);
  });
});

describe('Phase 5-8 API End-to-End Flow', () => {
  it('runs preferences, portal alert ingest, match scoring, prepare, decision, and daily report', async () => {
    const tables: Record<string, Array<Record<string, unknown>>> = {
      profiles: [
        {
          id: 'p-1',
          user_id: 'u-1',
          full_name: 'Kiran Patel',
          email: 'kiran@example.com',
          phone: '9999999999',
          current_location: 'Bengaluru',
          headline: 'Backend Developer',
          summary: 'Java developer',
          graduation_year: 2024,
          linkedin_url: '',
          github_url: '',
          portfolio_url: '',
          education: [{ institution: 'NIT', degree: 'B.Tech', fieldOfStudy: 'CS', startYear: 2020, endYear: 2024, gradeOrCgpa: '8.5', highlights: [] }],
          work_experience: [],
          internship_experience: [],
          projects: [],
          certifications: [],
          achievements: [],
          profile_verified: true,
          created_at: '',
          updated_at: '',
        },
      ],
      skills: [
        {
          id: 's-1',
          user_id: 'u-1',
          name: 'Java',
          normalized_name: 'java',
          category: 'programming_language',
          proficiency_tier: 'professional',
          years_of_experience: 1,
          evidence_note: 'Work',
          source: 'resume',
          verified: true,
          created_at: '',
          updated_at: '',
        },
      ],
      resumes: [
        {
          id: 'r-1',
          user_id: 'u-1',
          version_name: 'Backend v1',
          target_category: 'backend',
          file_name: 'be.pdf',
          file_path: 'u-1/be.pdf',
          mime_type: 'application/pdf',
          file_size_bytes: 100,
          file_hash: 'abc',
          extracted_text: 'Kiran Patel Backend Developer Java PostgreSQL',
          parsed_data: null,
          parse_status: 'parsed',
          parse_error: null,
          parsed_at: null,
          is_primary: true,
          created_at: '',
          updated_at: '',
        },
      ],
      job_preferences: [],
      portal_accounts: [],
      jobs: [],
      job_matches: [],
      applications: [],
      approvals: [],
      application_events: [],
      audit_logs: [],
      notification_preferences: [],
      daily_reports: [],
    };

    const makeClient = () =>
      ({
        auth: {
          getUser: async (tok: string) =>
            tok === 'ok'
              ? { data: { user: { id: 'u-1', email: 'kiran@example.com' } }, error: null }
              : { data: { user: null }, error: { message: 'bad' } },
        },
        from: (table: string) => {
          const filters: Array<(r: Record<string, unknown>) => boolean> = [];
          let mode: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
          let payload: unknown = null;

          const run = async () => {
            const rows = (tables[table] ??= []);
            if (mode === 'select') {
              const matched = rows.filter((r) => filters.every((f) => f(r)));
              return { data: matched, count: matched.length, error: null };
            }
            if (mode === 'insert' || mode === 'upsert') {
              const items = (Array.isArray(payload) ? payload : [payload]).map((item) => ({
                id: `${table}-${rows.length + 1}`,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                is_active: true,
                work_mode: 'unknown',
                mandatory_qualifications: [],
                preferred_skills: [],
                required_skills: [],
                ...item,
              }));
              rows.push(...items);
              return { data: items, error: null };
            }
            if (mode === 'update') {
              const matched = rows.filter((r) => filters.every((f) => f(r)));
              for (const r of matched) Object.assign(r, payload);
              return { data: matched, error: null };
            }
            return { data: [], error: null };
          };

          const q: Record<string, unknown> = {
            select: () => q,
            insert: (d: unknown) => {
              mode = 'insert';
              payload = d;
              return q;
            },
            upsert: (d: unknown) => {
              mode = 'upsert';
              payload = d;
              return q;
            },
            update: (d: unknown) => {
              mode = 'update';
              payload = d;
              return q;
            },
            delete: () => {
              mode = 'delete';
              return q;
            },
            eq: (col: string, val: unknown) => {
              filters.push((r) => r[col] === val);
              return q;
            },
            gte: () => q,
            lt: () => q,
            order: () => q,
            limit: () => q,
            maybeSingle: async () => {
              const r = await run();
              return { data: r.data[0] ?? null, error: null };
            },
            single: async () => {
              const r = await run();
              return { data: r.data[0] ?? null, error: null };
            },
            then: (res: (v: unknown) => void, rej: (e: unknown) => void) => run().then(res, rej),
          };
          return q;
        },
      }) as unknown as SupabaseClient;

    const client = makeClient();
    const deps: AppDependencies = {
      getAdminClient: () => client,
      createUserClient: () => client,
      extractText: async () => '',
      parseResume: async () => {
        throw new Error('not used');
      },
      extractJob: async () => ({
        mandatoryQualifications: ['B.Tech'],
        requiredSkills: ['Java'],
        preferredSkills: [],
        educationRequirements: ['B.Tech'],
        experienceMinYears: 0,
        experienceMaxYears: 2,
        workMode: 'hybrid',
        salaryMinInr: null,
        salaryMaxInr: null,
        roleCategory: 'backend',
        applicationQuestions: [],
      }),
      prepareApplication: async () => ({
        coverLetter: 'Dear Hiring Team, I bring verified Java backend experience.',
        formAnswers: [],
        unansweredQuestions: [],
        containsLegalOrSensitiveConsent: false,
      }),
    };

    const app = createApp(deps, { disableRateLimit: true });

    // 1. Update preferences
    const prefRes = await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer ok')
      .send({
        targetRoles: ['Backend Developer'],
        targetIndustries: ['SaaS'],
        preferredCompanies: [],
        preferredLocations: ['Bengaluru'],
        workModes: ['hybrid'],
        minSalaryInr: 600000,
        expectedSalaryInr: 1000000,
        maxExperienceYears: 2,
        employmentTypes: ['full_time'],
        internshipOrFulltime: 'full_time',
        noticePeriodDays: 15,
        companySizes: ['51-200'],
        startupOrEstablished: 'any',
        autoApplyMinScore: 90,
        approvalMinScore: 80,
        manualReviewMinScore: 70,
        dailyAutoApplyLimit: 10,
      });
    expect(prefRes.status).toBe(200);

    // 2. Ingest LinkedIn alert
    const ingestRes = await request(app)
      .post('/api/portals/linkedin/ingest-alert')
      .set('Authorization', 'Bearer ok')
      .send({
        format: 'email_text',
        rawEmailOrFeed:
          'Backend Developer at FinTech Corp - Bengaluru\nhttps://www.linkedin.com/jobs/view/555111',
      });
    expect(ingestRes.status).toBe(200);
    expect(ingestRes.body.insertedCount).toBe(1);

    const jobId = tables.jobs[0]!.id as string;

    // 3. Evaluate match
    const matchRes = await request(app)
      .post(`/api/matches/${jobId}/evaluate`)
      .set('Authorization', 'Bearer ok');
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.evaluation.matchedSkills).toContain('Java');

    // 4. Prepare application
    const prepRes = await request(app)
      .post('/api/applications/prepare')
      .set('Authorization', 'Bearer ok')
      .send({ jobId, questions: [] });
    expect(prepRes.status).toBe(201);
    const appId = prepRes.body.application.id as string;

    // 5. Complete manually requires confirmationId
    const failConfirm = await request(app)
      .post(`/api/applications/${appId}/decision`)
      .set('Authorization', 'Bearer ok')
      .send({ action: 'complete_manual' });
    expect(failConfirm.status).toBe(400);

    const okConfirm = await request(app)
      .post(`/api/applications/${appId}/decision`)
      .set('Authorization', 'Bearer ok')
      .send({ action: 'complete_manual', confirmationId: 'LI-CONFIRM-999' });
    expect(okConfirm.status).toBe(200);
    expect(okConfirm.body.application.status).toBe('submitted');

    // 6. Analytics & Daily report
    const analyticsRes = await request(app)
      .get('/api/reports/analytics')
      .set('Authorization', 'Bearer ok');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.submittedCount).toBe(1);

    const dailyRes = await request(app)
      .post('/api/reports/daily/generate')
      .set('Authorization', 'Bearer ok');
    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.report.submitted_count).toBe(1);
  });
});
