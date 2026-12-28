-- Accept a pending friend request through a single checked function, so
-- clients no longer need direct UPDATE access to friendships.
-- Additive: safe to run before the app code that calls it is deployed.

CREATE OR REPLACE FUNCTION public.accept_friend_request(request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_sender uuid;
  v_now timestamptz := now();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Only the recipient of a still-pending request may accept it. The status and
  -- recipient checks are part of the UPDATE, so concurrent calls can't both pass.
  UPDATE public.friendships f
  SET status = 'accepted', accepted_at = v_now
  WHERE f.id = request_id
    AND f.status = 'pending'
    AND f.friend_id = v_caller
    AND f.user_id <> f.friend_id
  RETURNING f.user_id INTO v_sender;

  IF v_sender IS NULL THEN
    RAISE EXCEPTION 'Friend request not found' USING ERRCODE = 'no_data_found';
  END IF;

  -- Reciprocal row so both people see each other as friends.
  INSERT INTO public.friendships (user_id, friend_id, status, accepted_at)
  VALUES (v_caller, v_sender, 'accepted', v_now)
  ON CONFLICT (user_id, friend_id)
  DO UPDATE SET status = 'accepted', accepted_at = EXCLUDED.accepted_at;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_friend_request(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_friend_request(uuid) TO authenticated;
