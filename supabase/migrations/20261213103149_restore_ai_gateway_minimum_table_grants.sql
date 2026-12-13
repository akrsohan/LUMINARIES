-- Exact SQL recovered from Production's supabase_migrations.schema_migrations record.
-- This migration was already applied in Production as version 20261213103149.
-- Keep this file so future local/remote migration histories remain aligned.
-- The Edge Function uses the service_role client for direct reads and usage telemetry.
-- Keep grants minimal: it only needs SELECT on chat history/request links and INSERT for usage logs.
-- RLS remains enabled; service_role is a trusted server-only credential and must never reach the browser.
GRANT SELECT ON TABLE public.messages, public.ai_chat_requests TO service_role;
GRANT INSERT ON TABLE public.ai_usage_logs TO service_role;
