-- Enables pg_net so the per-minute cron job can call the push-dispatch Edge
-- Function via net.http_post. No secrets are stored here; the function URL
-- and bearer token live in Supabase Vault (see supabase/ops/*.sql).
create extension if not exists pg_net;
