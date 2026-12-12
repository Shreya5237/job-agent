# Autonomous AI Job Application Agent

Personal AI-powered job discovery, candidate profiling, compatibility scoring, and hybrid application automation platform.

## Implemented Architecture

1. **Database & Auth (`database/migrations/0001_initial_schema.sql`, `supabase/config.toml`)**:
   - PostgreSQL relational schema (`profiles`, `resumes`, `skills`, `job_preferences`, `portal_accounts`, `jobs`, `job_matches`, `applications`, `approvals`, `application_events`, `audit_logs`, `notification_preferences`, `daily_reports`).
   - Row Level Security (`auth.uid() = user_id`), signup trigger, and private `resumes` Supabase Storage bucket.
2. **Candidate Profile & Resume Intelligence (`@job-agent/shared`, `@job-agent/ai`, `@job-agent/api`)**:
   - Multi-version `.pdf`, `.docx`, and `.doc` resume upload, signature verification, and text extraction.
   - Structured Outputs resume parser (`parseResumeText`) with strict anti-fabrication grounding and 4-tier skill boundaries (`professional`, `known`, `learning`, `theoretical`).
3. **Job Preference Engine & Discovery Queue (`@job-agent/workers`, `/dashboard/preferences`, `/dashboard/jobs`)**:
   - Editable target roles, industries, companies, locations, work modes, compensation, experience caps, notice period, and AI score thresholds.
   - BullMQ discovery, submission, and daily-report queues (`workers/src/worker-runner.ts`) with Redis availability checks and multi-signal job deduplication (portal ID, canonical URL hash, description hash, and Jaccard similarity >= 0.85).
4. **All 16 Portal Connector Modules (`integrations/<portal>/`, `@job-agent/integrations`)**:
   - Isolated modules for `naukri`, `linkedin`, `indeed`, `foundit`, `instahyre`, `cutshort`, `wellfound`, `hirist`, `internshala`, `freshersworld`, `unstop`, `apna`, `iimjobs`, `glassdoor`, `michael-page`, and `herkey`.
   - Policy-compliant discovery via authorized job-alert email / RSS / Atom feed ingestion and manual URL import, with Manual Handoff enforced where portals prohibit automated bot submissions or use anti-bot/CAPTCHA controls.
5. **AI Matching & Application Preparation (`ai/src/job-extractor.ts`, `job-matcher.ts`, `resume-selector.ts`, `answer-generator.ts`)**:
   - Evidence-based weighted scoring (Skills 35%, Experience 20%, Role 20%, Education 10%, Location 10%, Salary 5%) with hard eligibility overrides.
   - Grounded cover letter & screening answer generation without fabricating experience.
6. **Hybrid Approval Center & Policy Guard (`@job-agent/automation`, `/dashboard/approvals`)**:
   - Mode A/B eligibility checks, state transition guard, inline editing, and explicit submission confirmation tracking.
7. **Analytics, Notifications & Daily Reports (`/dashboard/reports`)**:
   - Portal/company breakdown, match-score distribution, interview conversion rate, notification preferences, and Markdown daily reports.
8. **Scheduling & Deployment (`workflows/n8n/`, `apps/*/Dockerfile`, `cloudbuild.yaml`)**:
   - n8n workflow template and multi-stage Docker / Google Cloud Run deployment configuration.

## Running Locally

```powershell
cd d:\work\job-agent
npm install
npm run build
```

Configure `apps/api/.env` and `apps/web/.env.local` from `.env.example`, apply `database/migrations/0001_initial_schema.sql` to Supabase, then run:

```powershell
# Terminal 1 (API)
npm run dev:api

# Terminal 2 (Frontend)
npm run dev:web

# Terminal 3 (Optional BullMQ Worker)
npm run start:worker --workspace=@job-agent/workers
```

## Testing

```powershell
npm run typecheck
npm test
```
