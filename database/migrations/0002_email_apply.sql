-- ============================================================================
-- 0002_email_apply.sql
-- Encrypted SMTP / Gmail App Password config for Direct Email Applications
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.email_sender_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
  smtp_port INTEGER NOT NULL DEFAULT 465 CHECK (smtp_port BETWEEN 1 AND 65535),
  smtp_secure BOOLEAN NOT NULL DEFAULT TRUE,
  sender_email TEXT NOT NULL,
  encrypted_app_password TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_email_sender_configs_updated_at
  BEFORE UPDATE ON public.email_sender_configs
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.email_sender_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "email_sender_configs_select_own" ON public.email_sender_configs;
CREATE POLICY "email_sender_configs_select_own"
  ON public.email_sender_configs FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "email_sender_configs_insert_own" ON public.email_sender_configs;
CREATE POLICY "email_sender_configs_insert_own"
  ON public.email_sender_configs FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "email_sender_configs_update_own" ON public.email_sender_configs;
CREATE POLICY "email_sender_configs_update_own"
  ON public.email_sender_configs FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "email_sender_configs_delete_own" ON public.email_sender_configs;
CREATE POLICY "email_sender_configs_delete_own"
  ON public.email_sender_configs FOR DELETE USING (auth.uid() = user_id);
