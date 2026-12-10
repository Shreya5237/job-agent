import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ParsedResumeData } from '@job-agent/shared';
import { createApp } from '../apps/api/src/app.js';
import type { AppDependencies } from '../apps/api/src/types/deps.js';

interface InMemoryStore {
  profiles: Array<Record<string, unknown>>;
  skills: Array<Record<string, unknown>>;
  resumes: Array<Record<string, unknown>>;
  jobs: Array<Record<string, unknown>>;
  job_matches: Array<Record<string, unknown>>;
  applications: Array<Record<string, unknown>>;
  approvals: Array<Record<string, unknown>>;
  portal_accounts: Array<Record<string, unknown>>;
  audit_logs: Array<Record<string, unknown>>;
  storage: Map<string, Buffer>;
}

function createMockSupabase(store: InMemoryStore, validUserId: string): SupabaseClient {
  const buildQuery = (table: keyof Omit<InMemoryStore, 'storage'>) => {
    let filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: unknown = null;

    const execute = async () => {
      const rows = store[table];
      if (mode === 'select') {
        const matched = rows.filter((r) => filters.every((fn) => fn(r)));
        return { data: matched, count: matched.length, error: null };
      }
      if (mode === 'insert') {
        const items = (Array.isArray(payload) ? payload : [payload]).map((item) => ({
          id: `${String(table)}-${rows.length + 1}-${Math.random().toString(36).slice(2, 7)}`,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          education: [],
          work_experience: [],
          internship_experience: [],
          projects: [],
          certifications: [],
          achievements: [],
          profile_verified: false,
          full_name: '',
          email: '',
          phone: '',
          current_location: '',
          headline: '',
          summary: '',
          graduation_year: null,
          linkedin_url: '',
          github_url: '',
          portfolio_url: '',
          ...item,
        }));
        rows.push(...items);
        return { data: items, error: null };
      }
      if (mode === 'update') {
        const matched = rows.filter((r) => filters.every((fn) => fn(r)));
        for (const r of matched) {
          Object.assign(r, payload, { updated_at: new Date().toISOString() });
        }
        return { data: matched, error: null };
      }
      if (mode === 'delete') {
        const kept = rows.filter((r) => !filters.every((fn) => fn(r)));
        store[table] = kept;
        return { data: [], error: null };
      }
      return { data: [], error: null };
    };

    const chain: Record<string, unknown> = {
      select: () => chain,
      insert: (data: unknown) => {
        mode = 'insert';
        payload = data;
        return chain;
      },
      update: (data: unknown) => {
        mode = 'update';
        payload = data;
        return chain;
      },
      delete: () => {
        mode = 'delete';
        return chain;
      },
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return chain;
      },
      order: () => chain,
      maybeSingle: async () => {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: first, error: res.error };
      },
      single: async () => {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: first, error: res.error };
      },
      then: (resolve: (val: unknown) => void, reject: (err: unknown) => void) =>
        execute().then(resolve, reject),
    };
    return chain;
  };

  return {
    auth: {
      getUser: async (token: string) => {
        if (token === 'valid-test-token') {
          return { data: { user: { id: validUserId, email: 'test@example.com' } }, error: null };
        }
        return { data: { user: null }, error: { message: 'Invalid token' } };
      },
    },
    storage: {
      from: () => ({
        upload: async (filePath: string, buf: Buffer) => {
          store.storage.set(filePath, buf);
          return { data: { path: filePath }, error: null };
        },
        createSignedUrl: async (filePath: string) => ({
          data: { signedUrl: `https://example.supabase.co/signed/${encodeURIComponent(filePath)}` },
          error: null,
        }),
        remove: async (paths: string[]) => {
          for (const p of paths) store.storage.delete(p);
          return { data: [], error: null };
        },
      }),
    },
    from: (table: keyof Omit<InMemoryStore, 'storage'>) => buildQuery(table),
  } as unknown as SupabaseClient;
}

function setupTestApp() {
  const store: InMemoryStore = {
    profiles: [],
    skills: [],
    resumes: [],
    jobs: [],
    job_matches: [],
    applications: [],
    approvals: [],
    portal_accounts: [],
    audit_logs: [],
    storage: new Map(),
  };

  const client = createMockSupabase(store, 'user-123');

  const mockParsedResume: ParsedResumeData = {
    fullName: 'Vikram Rao',
    email: 'vikram@example.com',
    phone: '+91 9000011111',
    currentLocation: 'Hyderabad, India',
    headline: 'Java Backend Developer',
    summary: 'Experienced in Spring Boot & PostgreSQL.',
    graduationYear: 2024,
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    education: [],
    workExperience: [],
    internshipExperience: [],
    projects: [],
    certifications: [],
    achievements: [],
    skills: [
      {
        name: 'Java',
        category: 'programming_language',
        proficiencyTier: 'professional',
        yearsOfExperience: 1,
        evidenceNote: 'Backend internship',
      },
      {
        name: 'Rust',
        category: 'programming_language',
        proficiencyTier: 'learning',
        yearsOfExperience: 0,
        evidenceNote: 'Currently learning',
      },
    ],
    extractionNotes: [],
  };

  const deps: AppDependencies = {
    getAdminClient: () => client,
    createUserClient: () => client,
    extractText: async () =>
      'Vikram Rao - Java Backend Developer with Spring Boot and PostgreSQL experience. Learning Rust.',
    parseResume: async () => mockParsedResume,
  };

  return { app: createApp(deps, { disableRateLimit: true }), store };
}

describe('Express API Integration (Phase 1-2)', () => {
  it('returns health status without auth', async () => {
    const { app } = setupTestApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('blocks unauthenticated requests and invalid tokens', async () => {
    const { app } = setupTestApp();
    const noAuth = await request(app).get('/api/profile');
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app)
      .get('/api/profile')
      .set('Authorization', 'Bearer bad-token');
    expect(badAuth.status).toBe(401);
  });

  it('rejects learning skills with professional years > 0', async () => {
    const { app } = setupTestApp();
    const res = await request(app)
      .put('/api/profile/skills')
      .set('Authorization', 'Bearer valid-test-token')
      .send({
        skills: [
          {
            name: 'Go',
            category: 'programming_language',
            proficiencyTier: 'learning',
            yearsOfExperience: 2,
          },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('completes end-to-end resume upload, AI parse, profile apply, and dashboard overview', async () => {
    const { app, store } = setupTestApp();

    // 1. Upload resume
    const uploadRes = await request(app)
      .post('/api/resumes/upload')
      .set('Authorization', 'Bearer valid-test-token')
      .field('versionName', 'Java Backend v1')
      .field('targetCategory', 'backend')
      .field('isPrimary', 'true')
      .attach('file', Buffer.from('%PDF-1.4 sample binary'), {
        filename: 'vikram_resume.pdf',
        contentType: 'application/pdf',
      });

    expect(uploadRes.status).toBe(201);
    const resumeId = uploadRes.body.resume.id as string;
    expect(uploadRes.body.resume.isPrimary).toBe(true);
    expect(store.storage.size).toBe(1);

    // 2. Parse resume
    const parseRes = await request(app)
      .post(`/api/resumes/${resumeId}/parse`)
      .set('Authorization', 'Bearer valid-test-token');

    expect(parseRes.status).toBe(200);
    expect(parseRes.body.resume.parseStatus).toBe('parsed');
    expect(parseRes.body.resume.parsedData.fullName).toBe('Vikram Rao');

    // 3. Apply reviewed data to profile
    const applyRes = await request(app)
      .post(`/api/resumes/${resumeId}/apply-to-profile`)
      .set('Authorization', 'Bearer valid-test-token')
      .send({
        profile: {
          ...parseRes.body.resume.parsedData,
          profileVerified: true,
        },
        skills: parseRes.body.resume.parsedData.skills.map((s: Record<string, unknown>) => ({
          ...s,
          source: 'resume',
          verified: true,
        })),
      });

    expect(applyRes.status).toBe(200);
    expect(applyRes.body.profile.fullName).toBe('Vikram Rao');
    expect(applyRes.body.profile.profileVerified).toBe(true);
    expect(applyRes.body.skills).toHaveLength(2);

    // 4. Dashboard overview reflects real saved state & all 16 portals
    const dashRes = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', 'Bearer valid-test-token');

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.candidateReadiness.resumeCount).toBe(1);
    expect(dashRes.body.candidateReadiness.profileVerified).toBe(true);
    expect(dashRes.body.candidateReadiness.skillsByTier.professional).toBe(1);
    expect(dashRes.body.candidateReadiness.skillsByTier.learning).toBe(1);
    expect(dashRes.body.portals).toHaveLength(16);
  });
});
