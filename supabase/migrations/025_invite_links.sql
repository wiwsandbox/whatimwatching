-- One personal invite link per member, and the function that connects two people
-- when someone joins through it. Additive: safe to run before the app code.

CREATE TABLE IF NOT EXISTS public.invite_links (
  code text PRIMARY KEY CHECK (char_length(code) >= 10),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.invite_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own invite link" ON public.invite_links;
CREATE POLICY "Users can view their own invite link"
  ON public.invite_links FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Supabase grants everything on new tables by default. Clients only ever read
-- their own row; codes are created by server routes with the service role.
REVOKE ALL ON public.invite_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.invite_links TO authenticated;
GRANT ALL ON public.invite_links TO service_role;

-- Connects p_user_id with the owner of p_code. Returns no row for an unknown
-- code or the caller's own code. Both directions are written together, and
-- new_connection is true for exactly one call per pair, even if several arrive
-- at once, so the inviter is only notified once.
CREATE OR REPLACE FUNCTION public.redeem_invite(p_code text, p_user_id uuid)
RETURNS TABLE (inviter_id uuid, new_connection boolean)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_inviter uuid;
  v_new boolean;
BEGIN
  SELECT l.user_id INTO v_inviter
  FROM public.invite_links l
  WHERE l.code = p_code;

  IF v_inviter IS NULL OR v_inviter = p_user_id THEN
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    least(v_inviter, p_user_id)::text || greatest(v_inviter, p_user_id)::text, 0));

  v_new := NOT EXISTS (
    SELECT 1 FROM public.friendships f
    WHERE f.status = 'accepted'
      AND ((f.user_id = v_inviter AND f.friend_id = p_user_id)
        OR (f.user_id = p_user_id AND f.friend_id = v_inviter))
  );

  INSERT INTO public.friendships AS f (user_id, friend_id, status, accepted_at)
  VALUES
    (v_inviter, p_user_id, 'accepted', now()),
    (p_user_id, v_inviter, 'accepted', now())
  ON CONFLICT (user_id, friend_id)
  DO UPDATE SET status = 'accepted', accepted_at = EXCLUDED.accepted_at
  WHERE f.status <> 'accepted';

  RETURN QUERY SELECT v_inviter, v_new;
END;
$$;

-- Server only: it takes the user id as an argument, so clients must not call it.
REVOKE ALL ON FUNCTION public.redeem_invite(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_invite(text, uuid) TO service_role;
