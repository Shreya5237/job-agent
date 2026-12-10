-- ============================================================================
-- 0001_initial_schema.sql
-- Autonomous AI Job Application Agent - Core Relational Schema, RLS & Storage
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared helper function for updated_at timestamps
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (Candidate Profile)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  current_location TEXT NOT NULL DEFAULT '',
  headline TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  graduation_year INTEGER CHECK (graduation_year IS NULL OR (graduation_year >= 1970 AND graduation_year <= 2040)),
  linkedin_url TEXT NOT NULL DEFAULT '',
  github_url TEXT NOT NULL DEFAULT '',
  portfolio_url TEXT NOT NULL DEFAULT '',
  education JSONB NOT NULL DEFAULT '[]'::jsonb,
  work_experience JSONB NOT NULL DEFAULT '[]'::jsonb,
  internship_experience JSONB NOT NULL DEFAULT '[]'::jsonb,
  projects JSONB NOT NULL DEFAULT '[]'::jsonb,
  certifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
  profile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 2. resumes (Multi-version Resume Storage & Parse Results)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.resumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version_name TEXT NOT NULL,
  target_category TEXT NOT NULL DEFAULT 'general',
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  file_hash TEXT NOT NULL,
  extracted_text TEXT NOT NULL DEFAULT '',
  parsed_data JSONB,
  parse_status TEXT NOT NULL DEFAULT 'uploaded' CHECK (parse_status IN ('uploaded', 'parsing', 'parsed', 'failed')),
  parse_error TEXT,
  parsed_at TIMESTAMPTZ,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resumes_user_id ON public.resumes(user_id);
CREATE INDEX IF NOT EXISTS idx_resumes_user_hash ON public.resumes(user_id, file_hash);
CREATE UNIQUE INDEX IF NOT EXISTS idx_resumes_one_primary_per_user
  ON public.resumes(user_id) WHERE is_primary = TRUE;

CREATE TRIGGER trg_resumes_updated_at
  BEFORE UPDATE ON public.resumes
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 3. skills (Strictly separating known / professional / learning / theoretical)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other' CHECK (
    category IN (
      'programming_language',
      'framework',
      'database',
      'tool',
      'cloud_devops',
      'domain',
      'soft_skill',
      'other'
    )
  ),
  proficiency_tier TEXT NOT NULL CHECK (
    proficiency_tier IN ('known', 'professional', 'learning', 'theoretical')
  ),
  years_of_experience NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (
    years_of_experience >= 0 AND
    -- Enforce rule: learning/theoretical skills must not carry professional years
    (proficiency_tier IN ('known', 'professional') OR years_of_experience = 0)
  ),
  evidence_note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('resume', 'manual')),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_skills_user_normalized UNIQUE (user_id, normalized_name)
);

CREATE INDEX IF NOT EXISTS idx_skills_user_tier ON public.skills(user_id, proficiency_tier);

CREATE TRIGGER trg_skills_updated_at
  BEFORE UPDATE ON public.skills
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. job_preferences (Configurable Job Preference Engine)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  target_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  target_industries TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  preferred_companies TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  preferred_locations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  work_modes TEXT[] NOT NULL DEFAULT ARRAY['remote', 'hybrid', 'onsite']::TEXT[],
  min_salary_inr NUMERIC(14,2) CHECK (min_salary_inr IS NULL OR min_salary_inr >= 0),
  expected_salary_inr NUMERIC(14,2) CHECK (expected_salary_inr IS NULL OR expected_salary_inr >= 0),
  max_experience_years NUMERIC(4,1) CHECK (max_experience_years IS NULL OR max_experience_years >= 0),
  employment_types TEXT[] NOT NULL DEFAULT ARRAY['full_time']::TEXT[],
  internship_or_fulltime TEXT NOT NULL DEFAULT 'full_time' CHECK (
    internship_or_fulltime IN ('internship', 'full_time', 'both')
  ),
  notice_period_days INTEGER NOT NULL DEFAULT 0 CHECK (notice_period_days >= 0),
  company_sizes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  startup_or_established TEXT NOT NULL DEFAULT 'any' CHECK (
    startup_or_established IN ('startup', 'established', 'any')
  ),
  auto_apply_min_score INTEGER NOT NULL DEFAULT 90 CHECK (auto_apply_min_score BETWEEN 0 AND 100),
  approval_min_score INTEGER NOT NULL DEFAULT 80 CHECK (approval_min_score BETWEEN 0 AND 100),
  manual_review_min_score INTEGER NOT NULL DEFAULT 70 CHECK (manual_review_min_score BETWEEN 0 AND 100),
  daily_auto_apply_limit INTEGER NOT NULL DEFAULT 10 CHECK (daily_auto_apply_limit >= 0 AND daily_auto_apply_limit <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_job_preferences_updated_at
  BEFORE UPDATE ON public.job_preferences
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. portal_accounts (All 16 Mandatory Target Portals)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.portal_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  portal_name TEXT NOT NULL CHECK (
    portal_name IN (
      'naukri', 'linkedin', 'indeed', 'foundit',
      'instahyre', 'cutshort', 'wellfound', 'hirist',
      'internshala', 'freshersworld', 'unstop', 'apna',
      'iimjobs', 'glassdoor', 'michael-page', 'herkey'
    )
  ),
  portal_category TEXT NOT NULL CHECK (
    portal_category IN ('general', 'tech_startups', 'freshers_students', 'experienced_specialized')
  ),
  auth_status TEXT NOT NULL DEFAULT 'disconnected' CHECK (
    auth_status IN ('connected', 'disconnected', 'needs_authentication', 'expired')
  ),
  discovery_available BOOLEAN NOT NULL DEFAULT FALSE,
  extraction_available BOOLEAN NOT NULL DEFAULT FALSE,
  preparation_available BOOLEAN NOT NULL DEFAULT FALSE,
  submission_available BOOLEAN NOT NULL DEFAULT FALSE,
  automation_permission_status TEXT NOT NULL DEFAULT 'unverified' CHECK (
    automation_permission_status IN (
      'official_api_permitted',
      'authorized_feed_only',
      'permitted_browser_workflow',
      'manual_handoff_only',
      'prohibited',
      'unverified'
    )
  ),
  policy_notes TEXT NOT NULL DEFAULT '',
  encrypted_credentials TEXT,
  encrypted_session_state TEXT,
  rate_limit_per_hour INTEGER NOT NULL DEFAULT 30 CHECK (rate_limit_per_hour > 0),
  discovery_interval_minutes INTEGER NOT NULL DEFAULT 360 CHECK (discovery_interval_minutes >= 15),
  last_synced_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_portal_accounts_user_portal UNIQUE (user_id, portal_name)
);

CREATE INDEX IF NOT EXISTS idx_portal_accounts_user ON public.portal_accounts(user_id);

CREATE TRIGGER trg_portal_accounts_updated_at
  BEFORE UPDATE ON public.portal_accounts
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 6. jobs (Normalized Job Discovery Store with Deduplication Constraints)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  portal_name TEXT NOT NULL CHECK (
    portal_name IN (
      'naukri', 'linkedin', 'indeed', 'foundit',
      'instahyre', 'cutshort', 'wellfound', 'hirist',
      'internshala', 'freshersworld', 'unstop', 'apna',
      'iimjobs', 'glassdoor', 'michael-page', 'herkey'
    )
  ),
  portal_job_id TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  url_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  company_name TEXT NOT NULL,
  normalized_company TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  work_mode TEXT NOT NULL DEFAULT 'unknown' CHECK (work_mode IN ('remote', 'hybrid', 'onsite', 'unknown')),
  salary_min NUMERIC(14,2),
  salary_max NUMERIC(14,2),
  salary_currency TEXT NOT NULL DEFAULT 'INR',
  salary_raw TEXT NOT NULL DEFAULT '',
  experience_min_years NUMERIC(4,1),
  experience_max_years NUMERIC(4,1),
  mandatory_qualifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  description_raw TEXT NOT NULL,
  description_hash TEXT NOT NULL,
  posted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_jobs_user_portal_job_id UNIQUE (user_id, portal_name, portal_job_id),
  CONSTRAINT uq_jobs_user_url_hash UNIQUE (user_id, url_hash)
);

CREATE INDEX IF NOT EXISTS idx_jobs_user_active ON public.jobs(user_id, is_active, discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_dedup_company_title ON public.jobs(user_id, normalized_company, normalized_title);
CREATE INDEX IF NOT EXISTS idx_jobs_description_hash ON public.jobs(user_id, description_hash);

CREATE TRIGGER trg_jobs_updated_at
  BEFORE UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 7. job_matches (Weighted Evidence-Based AI Scoring)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  overall_score NUMERIC(5,2) NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  skills_score NUMERIC(5,2) NOT NULL CHECK (skills_score BETWEEN 0 AND 100),
  experience_score NUMERIC(5,2) NOT NULL CHECK (experience_score BETWEEN 0 AND 100),
  role_score NUMERIC(5,2) NOT NULL CHECK (role_score BETWEEN 0 AND 100),
  education_score NUMERIC(5,2) NOT NULL CHECK (education_score BETWEEN 0 AND 100),
  location_score NUMERIC(5,2) NOT NULL CHECK (location_score BETWEEN 0 AND 100),
  salary_score NUMERIC(5,2) NOT NULL CHECK (salary_score BETWEEN 0 AND 100),
  matched_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  mandatory_requirements_met BOOLEAN NOT NULL DEFAULT FALSE,
  recommendation_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  rejection_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  decision_tier TEXT NOT NULL CHECK (
    decision_tier IN ('auto_eligible', 'approval_required', 'manual_review', 'skip')
  ),
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_job_matches_user_job UNIQUE (user_id, job_id)
);

CREATE INDEX IF NOT EXISTS idx_job_matches_user_score ON public.job_matches(user_id, overall_score DESC);

CREATE TRIGGER trg_job_matches_updated_at
  BEFORE UPDATE ON public.job_matches
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 8. applications (Idempotent Application Lifecycle)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  job_match_id UUID REFERENCES public.job_matches(id) ON DELETE SET NULL,
  resume_id UUID REFERENCES public.resumes(id) ON DELETE SET NULL,
  portal_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'discovered' CHECK (
    status IN (
      'discovered',
      'matched',
      'prepared',
      'awaiting_approval',
      'approved',
      'submitted',
      'under_review',
      'interview',
      'rejected',
      'offered',
      'failed',
      'manual_handoff',
      'withdrawn'
    )
  ),
  mode TEXT NOT NULL DEFAULT 'manual_approval' CHECK (
    mode IN ('automatic', 'manual_approval', 'manual_handoff')
  ),
  cover_letter TEXT NOT NULL DEFAULT '',
  form_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  unanswered_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  submission_confirmation_id TEXT,
  submission_confirmed_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL,
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_error TEXT,
  applied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_applications_user_job UNIQUE (user_id, job_id),
  CONSTRAINT uq_applications_user_idempotency UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_applications_user_status ON public.applications(user_id, status, updated_at DESC);

CREATE TRIGGER trg_applications_updated_at
  BEFORE UPDATE ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 9. approvals (Human-in-the-Loop Approval Center)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID NOT NULL UNIQUE REFERENCES public.applications(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected', 'edited', 'manual_completed')
  ),
  reviewer_notes TEXT NOT NULL DEFAULT '',
  edited_answers JSONB,
  edited_resume_id UUID REFERENCES public.resumes(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approvals_user_status ON public.approvals(user_id, status);

CREATE TRIGGER trg_approvals_updated_at
  BEFORE UPDATE ON public.approvals
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 10. application_events (Application Audit Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.application_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  actor TEXT NOT NULL CHECK (actor IN ('system', 'user', 'ai', 'connector')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_application_events_app ON public.application_events(application_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 11. Supporting Tables: audit_logs, notification_preferences, daily_reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON public.audit_logs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  notify_high_match BOOLEAN NOT NULL DEFAULT TRUE,
  notify_approval_needed BOOLEAN NOT NULL DEFAULT TRUE,
  notify_submitted BOOLEAN NOT NULL DEFAULT TRUE,
  notify_failed BOOLEAN NOT NULL DEFAULT TRUE,
  notify_connection_expired BOOLEAN NOT NULL DEFAULT TRUE,
  notify_interview BOOLEAN NOT NULL DEFAULT TRUE,
  daily_report_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  daily_report_time_utc TEXT NOT NULL DEFAULT '18:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE IF NOT EXISTS public.daily_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  total_discovered INTEGER NOT NULL DEFAULT 0,
  total_relevant INTEGER NOT NULL DEFAULT 0,
  top_matches JSONB NOT NULL DEFAULT '[]'::jsonb,
  submitted_count INTEGER NOT NULL DEFAULT 0,
  awaiting_approval_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  interview_count INTEGER NOT NULL DEFAULT 0,
  report_markdown TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_daily_reports_user_date UNIQUE (user_id, report_date)
);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS) on ALL tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reports ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles',
    'resumes',
    'skills',
    'job_preferences',
    'portal_accounts',
    'jobs',
    'job_matches',
    'applications',
    'approvals',
    'application_events',
    'audit_logs',
    'notification_preferences',
    'daily_reports'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_select_own" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_select_own" ON public.%I FOR SELECT USING (auth.uid() = user_id);', tbl, tbl);

    EXECUTE format('DROP POLICY IF EXISTS "%s_insert_own" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_insert_own" ON public.%I FOR INSERT WITH CHECK (auth.uid() = user_id);', tbl, tbl);

    EXECUTE format('DROP POLICY IF EXISTS "%s_update_own" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_update_own" ON public.%I FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);', tbl, tbl);

    EXECUTE format('DROP POLICY IF EXISTS "%s_delete_own" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_delete_own" ON public.%I FOR DELETE USING (auth.uid() = user_id);', tbl, tbl);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- Auto-bootstrap profile & notification preferences on user signup
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.job_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Private Supabase Storage Bucket for Resumes
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'resumes',
  'resumes',
  FALSE,
  10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = 10485760,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "resumes_bucket_select_own" ON storage.objects;
CREATE POLICY "resumes_bucket_select_own"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "resumes_bucket_insert_own" ON storage.objects;
CREATE POLICY "resumes_bucket_insert_own"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "resumes_bucket_update_own" ON storage.objects;
CREATE POLICY "resumes_bucket_update_own"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "resumes_bucket_delete_own" ON storage.objects;
CREATE POLICY "resumes_bucket_delete_own"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]);
