import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../apps/api/src/app.js';
import type { AppDependencies } from '../apps/api/src/types/deps.js';

function createTestClient() {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    profiles: [
      {
        id: 'p-1',
        user_id: 'u-1',
        full_name: 'Shreya Dev',
        email: 'shreya@example.com',
        phone: '+91 9000000000',
        current_location: 'Bengaluru',
        headline: 'Backend Developer',
        summary: 'Node.js & PostgreSQL',
        graduation_year: 2024,
        linkedin_url: '',
        github_url: '',
        portfolio_url: '',
        education: [],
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
    job_preferences: [
      {
        id: 'pref-1',
        user_id: 'u-1',
        target_roles: ['Backend Developer'],
        target_industries: [],
        preferred_companies: [],
        preferred_locations: ['Bengaluru'],
        work_modes: ['remote', 'hybrid'],
        min_salary_inr: 600000,
        expected_salary_inr: 1000000,
        max_experience_years: 2,
        employment_types: ['full_time'],
        internship_or_fulltime: 'full_time',
        notice_period_days: 15,
        company_sizes: [],
        startup_or_established: 'any',
        auto_apply_min_score: 90,
        approval_min_score: 80,
        manual_review_min_score: 70,
        daily_auto_apply_limit: 10,
        created_at: '',
        updated_at: '',
      },
    ],
    skills: [],
    resumes: [
      {
        id: 'r-1',
        user_id: 'u-1',
        version_name: 'Primary Resume',
        target_category: 'backend',
        file_name: 'resume.pdf',
        file_path: 'u-1/resume.pdf',
        mime_type: 'application/pdf',
        file_size_bytes: 1200,
        file_hash: 'abc',
        extracted_text: 'Backend Developer TypeScript PostgreSQL',
        parsed_data: null,
        parse_status: 'parsed',
        parse_error: null,
        parsed_at: null,
        is_primary: true,
        created_at: '',
        updated_at: '',
      },
    ],
    jobs: [],
    job_matches: [],
    applications: [],
    approvals: [],
    application_events: [],
    audit_logs: [],
    email_sender_configs: [],
  };

  const client = {
    auth: {
      getUser: async (tok: string) =>
        tok === 'ok'
          ? { data: { user: { id: 'u-1', email: 'shreya@example.com' } }, error: null }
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
  } as unknown as SupabaseClient;

  return { client, tables };
}

describe('Extension Copilot & Email Apply Routes', () => {
  it('allows chrome-extension CORS origins, imports batch jobs, returns copilot context, and reuses prepared apps', async () => {
    const { client, tables } = createTestClient();
    const deps: AppDependencies = {
      getAdminClient: () => client,
      createUserClient: () => client,
      extractText: async () => '',
      parseResume: async () => {
        throw new Error('unused');
      },
      prepareApplication: async () => ({
        coverLetter: 'Tailored cover letter grounded in Node.js experience.',
        formAnswers: [
          {
            question: 'What is your notice period?',
            answer: '15 days',
            confidence: 'verified',
            sourceEvidence: 'Job preferences',
          },
        ],
        unansweredQuestions: [],
        containsLegalOrSensitiveConsent: false,
      }),
    };

    const app = createApp(deps, { disableRateLimit: true });

    // 1. Batch import from Chrome extension with extension Origin header
    const extOrigin = 'chrome-extension://abcdefghijklmnopqrstuvwxyzabcdef';
    const importRes = await request(app)
      .post('/api/jobs/extension-import')
      .set('Origin', extOrigin)
      .set('Authorization', 'Bearer ok')
      .send({
        jobs: [
          {
            portalName: 'naukri',
            canonicalUrl: 'https://www.naukri.com/job-listings-backend-123',
            title: 'Backend Developer',
            companyName: 'CloudScale',
            location: 'Bengaluru',
            workMode: 'hybrid',
            descriptionRaw: 'Seeking Backend Developer skilled in Node.js and PostgreSQL.',
          },
        ],
      });

    expect(importRes.status).toBe(200);
    expect(importRes.headers['access-control-allow-origin']).toBe(extOrigin);
    expect(importRes.body.insertedCount).toBe(1);
    const jobId = tables.jobs[0]!.id as string;

    // 2. Copilot context returns profile + preferences + resumes
    const ctxRes = await request(app)
      .get('/api/applications/copilot-context')
      .set('Authorization', 'Bearer ok');
    expect(ctxRes.status).toBe(200);
    expect(ctxRes.body.profile.fullName).toBe('Shreya Dev');
    expect(ctxRes.body.preferences.noticePeriodDays).toBe(15);
    expect(ctxRes.body.resumes).toHaveLength(1);

    // 3. Prepare with reuseIfExists: true returns existing application on second call
    const p1 = await request(app)
      .post('/api/applications/prepare')
      .set('Authorization', 'Bearer ok')
      .send({ jobId, questions: ['What is your notice period?'], reuseIfExists: true });
    expect(p1.status).toBe(201);

    const p2 = await request(app)
      .post('/api/applications/prepare')
      .set('Authorization', 'Bearer ok')
      .send({ jobId, questions: ['What is your notice period?'], reuseIfExists: true });
    expect(p2.status).toBe(200);
    expect(p2.body.reused).toBe(true);

    // 4. Email apply config check
    const emailCfgRes = await request(app)
      .get('/api/email-apply/config')
      .set('Authorization', 'Bearer ok');
    expect(emailCfgRes.status).toBe(200);
    expect(emailCfgRes.body.configured).toBe(false);
  });
});
