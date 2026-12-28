-- Run ONLY after the app code that uses accept_friend_request (migration 023)
-- and an explicit profiles column list is live.

BEGIN;

-- ── profiles: signed-in users only, and never phone ─────────────────────────
-- The live DB had two open SELECT policies; policies are OR'd together, so both
-- have to go.
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Signed-in users can view profiles" ON public.profiles;
CREATE POLICY "Signed-in users can view profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

-- Revoking one column does nothing while a table-level SELECT grant exists, so
-- drop the table grant and grant back every column except phone.
--
-- IMPORTANT: a new profiles column is NOT readable by the app until it gets its
-- own grant:  GRANT SELECT (new_column) ON public.profiles TO authenticated;
-- Never grant phone. Server code that needs it uses the service role.
REVOKE SELECT ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  username,
  display_name,
  avatar_url,
  bio,
  created_at,
  deleted_at,
  last_active_at,
  onboarding_completed,
  onboarding_completed_at,
  signup_source,
  must_watch_remaining,
  unlimited_must_watch,
  first_recommendation_sent_at,
  first_recommendation_received_at,
  total_recommendations_sent,
  total_recommendations_received
) ON public.profiles TO authenticated;

-- ── friendships: clients can only create pending requests ───────────────────
DROP POLICY IF EXISTS "Users can insert friendships" ON public.friendships;
CREATE POLICY "Users can insert friendships"
  ON public.friendships FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND user_id <> friend_id
  );

-- Accepting goes through accept_friend_request(); no direct client updates.
DROP POLICY IF EXISTS "Users can accept or decline received friend requests" ON public.friendships;

COMMIT;
