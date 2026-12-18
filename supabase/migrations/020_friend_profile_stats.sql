-- Counts for the stats tile on a friend's profile: WATCHED, WATCHLIST, IN COMMON.
--
-- SECURITY INVOKER, so the existing watchlist SELECT policy
-- ("Users and friends can view watchlist", migration 006) still decides which
-- rows are visible. On top of that, the function refuses outright unless the
-- caller has an accepted friendship with p_friend_id, so a non-connection gets
-- an error rather than a row of zeros.

CREATE OR REPLACE FUNCTION public.friend_profile_stats(p_friend_id uuid)
RETURNS TABLE (watched_count integer, watchlist_count integer, in_common_count integer)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.friendships f
    WHERE f.status = 'accepted'
      AND (
        (f.user_id = v_me AND f.friend_id = p_friend_id)
        OR (f.friend_id = v_me AND f.user_id = p_friend_id)
      )
  ) THEN
    RAISE EXCEPTION 'not a connection' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT count(*)::int FROM public.watchlist w
      WHERE w.user_id = p_friend_id AND w.status = 'watched'),
    (SELECT count(*)::int FROM public.watchlist w
      WHERE w.user_id = p_friend_id AND w.status = 'to_watch'),
    (SELECT count(*)::int
      FROM public.watchlist theirs
      JOIN public.watchlist mine
        ON mine.tmdb_id = theirs.tmdb_id
       AND mine.media_type = theirs.media_type
       AND mine.user_id = v_me
       AND mine.status = 'watched'
      WHERE theirs.user_id = p_friend_id AND theirs.status = 'watched');
END;
$$;

REVOKE ALL ON FUNCTION public.friend_profile_stats(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.friend_profile_stats(uuid) TO authenticated;
