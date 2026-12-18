-- Favorite actors: up to 5 per user, ordered by position (1 = top pick).
-- name and profile_path are stored at save time so profiles render without a TMDB call.

CREATE TABLE IF NOT EXISTS public.favorite_actors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tmdb_person_id integer NOT NULL,
  name text NOT NULL,
  profile_path text,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT favorite_actors_user_person_key UNIQUE (user_id, tmdb_person_id),
  -- Deferrable so a reorder can swap positions inside one statement/transaction.
  CONSTRAINT favorite_actors_user_position_key UNIQUE (user_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS favorite_actors_person_idx ON public.favorite_actors (tmdb_person_id);

-- ── Hard cap of 5 rows per user ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.favorite_actors_enforce_max()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Serialise inserts per user so two concurrent adds can't both pass the count.
  PERFORM pg_advisory_xact_lock(hashtext('favorite_actors:' || NEW.user_id::text));
  IF (SELECT count(*) FROM public.favorite_actors WHERE user_id = NEW.user_id) >= 5 THEN
    RAISE EXCEPTION 'favorite_actors limit reached (max 5)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS favorite_actors_max_5 ON public.favorite_actors;
CREATE TRIGGER favorite_actors_max_5
  BEFORE INSERT ON public.favorite_actors
  FOR EACH ROW EXECUTE FUNCTION public.favorite_actors_enforce_max();

-- ── RLS (mirrors "Users and friends can view watchlist", migration 006) ──────
ALTER TABLE public.favorite_actors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and friends can view favorite actors" ON public.favorite_actors;
CREATE POLICY "Users and friends can view favorite actors"
  ON public.favorite_actors FOR SELECT
  USING (
    auth.uid() = favorite_actors.user_id
    OR EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
      AND (
        (f.user_id = auth.uid() AND f.friend_id = favorite_actors.user_id)
        OR (f.friend_id = auth.uid() AND f.user_id = favorite_actors.user_id)
      )
    )
  );

DROP POLICY IF EXISTS "Users can insert own favorite actors" ON public.favorite_actors;
CREATE POLICY "Users can insert own favorite actors"
  ON public.favorite_actors FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own favorite actors" ON public.favorite_actors;
CREATE POLICY "Users can update own favorite actors"
  ON public.favorite_actors FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own favorite actors" ON public.favorite_actors;
CREATE POLICY "Users can delete own favorite actors"
  ON public.favorite_actors FOR DELETE
  USING (auth.uid() = user_id);

-- ── Reorder: one UPDATE that sets every position from the given order ────────
-- p_person_ids is the caller's full list in the new order (index 1 = position 1).
CREATE OR REPLACE FUNCTION public.reorder_favorite_actors(p_person_ids integer[])
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  UPDATE public.favorite_actors fa
  SET position = o.pos
  FROM unnest(p_person_ids) WITH ORDINALITY AS o(person_id, pos)
  WHERE fa.user_id = auth.uid()
    AND fa.tmdb_person_id = o.person_id;
$$;

-- ── Remove one and compact the remaining positions to 1..n ──────────────────
CREATE OR REPLACE FUNCTION public.remove_favorite_actor(p_person_id integer)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  DELETE FROM public.favorite_actors
  WHERE user_id = auth.uid() AND tmdb_person_id = p_person_id;

  UPDATE public.favorite_actors fa
  SET position = r.rn
  FROM (
    SELECT id, row_number() OVER (ORDER BY position) AS rn
    FROM public.favorite_actors
    WHERE user_id = auth.uid()
  ) r
  WHERE fa.id = r.id AND fa.position <> r.rn;
$$;

REVOKE ALL ON FUNCTION public.reorder_favorite_actors(integer[]) FROM public, anon;
REVOKE ALL ON FUNCTION public.remove_favorite_actor(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reorder_favorite_actors(integer[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_favorite_actor(integer) TO authenticated;
