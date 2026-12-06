# Backend Requirements from Reference Review

The source contains no backend. The items here map verified local behaviors and requested full-stack capabilities to Supabase services; they are design requirements, not implemented migrations.

## Supabase services

- **Auth:** email/password signup/login, verification configuration, reset email, session refresh, logout, protected app routes, and guest behavior only if safely preserved.
- **Postgres:** owner-scoped profiles, conversations/messages, library items, preferences, file metadata, and usage events. Avoid a table for every UI concept unless a real query/use case needs it.
- **Storage:** private user uploads and avatars; signed URL access, ownership checks, size/type validation, and cleanup metadata.
- **Edge Functions:** all provider requests, secret use, usage/rate-limit checks, and server-controlled file processing where needed.
- **RLS:** every private row must enforce `auth.uid()` ownership (including related child messages and storage object paths). Never trust an owner ID supplied only by the browser.

## Candidate normalized records

| Table | Key fields / use | Access notes |
|---|---|---|
| `profiles` | `id` references `auth.users`, display name, avatar object path, timestamps | User can read/update own row; plan/role fields must not be freely user-editable |
| `conversations` | `id`, `user_id`, title, category, timestamps | Owner-only CRUD; index `(user_id, updated_at desc)` |
| `messages` | `id`, `conversation_id`, role, content, created_at, optional provider/model metadata | RLS via conversation owner; index `(conversation_id, created_at)` |
| `library_items` | `id`, `user_id`, title, category, body, source message/file optional, timestamps | Owner-only CRUD; index `(user_id, category, updated_at)` |
| `uploaded_files` | `id`, `user_id`, bucket/path, name, mime type, byte size, extraction status, timestamps | Owner-only metadata; private bucket objects scoped to user |
| `user_preferences` | `user_id`, theme, locale, safe model preference, timestamps | Owner-only; provider secrets must not be stored here |
| `ai_usage_logs` | `id`, `user_id`, task, provider/model, tokens/cost when returned, status, duration, timestamp | Insert via trusted Edge Function; user can read own aggregate/history only if needed |

Potential activity chart data can be derived from conversation/tool usage records. Do not persist client-generated analytics counts as authoritative state. Add indexes after identifying actual query patterns. Migrations must be version-controlled under a Supabase migrations folder.

Do not add `bookmarks`, `user_activity`, or `ai_provider_configs` by default: the inspected source has no bookmark action, standalone activity log, or provider catalogue. `ai_usage_logs` can support existing usage charts if actual history is required. Provider/model options can be public server configuration; API keys must remain Edge Function secrets and must never be stored in these tables.

## Current feature-to-backend mapping

- Replace `STORAGE_USERS_KEY` and `STORAGE_SESSION_KEY` local records with Supabase Auth and auth state.
- Replace `STORAGE_APP_KEY` serialized chats/library/counters with normalized tables and per-user RLS.
- Keep theme/locale as `user_preferences`; optional guest preferences can remain temporary client state until sign-in.
- Replace `STORAGE_SERVER_KEY` user-specified endpoint config with a controlled safe model/provider preference. Never permit arbitrary client-selected host + bearer secret as the production AI architecture.
- Move `askAI` to a server-side provider registry in Edge Functions. Secrets live only in function secrets; model IDs/provider public metadata can be non-secret config. Configure timeouts, bounded retries, safe error mapping, rate limits, request size, moderation/abuse controls as appropriate, and usage logging.
- Implement explicit supported tasks and validated result schemas. Do not treat successful HTTP status alone as valid AI output.
- Implement private uploads. PDF extraction must accept actual PDF files, enforce file size/type, extract text, report extraction failure, and never serve private documents publicly.
- Keep CSV/JSON profiling local by default. Replace naive CSV parsing with a standards-compliant parser and validate sizes; upload only if a concrete product need requires it.
- Implement workspace export/delete against authenticated rows and objects, with clear scope and recoverability behavior.

## Credentials and configuration

Needed later: Supabase project URL and anon/public key in frontend configuration; project access for migrations, Auth settings, bucket policies, and Edge Functions; provider credentials for the selected AI providers set as Edge Function secrets. Never expose service-role keys or provider keys in browser JavaScript, public database rows, screenshots, or committed env files. No credentials were supplied or tested during this analysis.

## Security issues to replace

- Fixed-salt client-side SHA-256 / FNV fallback does not provide safe password storage or identity.
- Browser-supplied Bearer key is sent directly to arbitrary configured HTTPS endpoint; user prompts also go to the direct external provider.
- LocalStorage is readable by same-origin JavaScript and is not authorization or durable multi-user isolation.
- Avatar data URLs have no size/type limits and can exhaust localStorage; use validated private Storage objects.
- `govWipeBtn` clears only local app state and is not a cloud account/data deletion mechanism.
