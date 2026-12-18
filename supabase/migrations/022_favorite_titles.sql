-- Favorite movies and TV shows: up to 5 of EACH per user, ordered by position.
-- One table, partitioned by media_type. favorite_actors stays separate.
-- title / poster_path / year are stored at save time so profiles render without a TMDB call.

CREATE TABLE IF NOT EXISTS public.favorite_titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('movie', 'tv')),
  tmdb_id integer NOT NULL,
  title text NOT NULL,
  poster_path text,
  year smallint,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT favorite_titles_user_type_tmdb_key UNIQUE (user_id, media_type, tmdb_id),
  -- Deferrable so a reorder can swap positions inside one statement.
  CONSTRAINT favorite_titles_user_type_position_key UNIQUE (user_id, media_type, position) DEFERRABLE INITIALLY DEFERRED
);

-- ── Hard cap of 5 rows per user per media_type (same mechanism as favorite_actors) ──
CREATE OR REPLACE FUNCTION public.favorite_titles_enforce_max()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('favorite_titles:' || NEW.user_id::text || ':' || NEW.media_type));
  IF (
    SELECT count(*) FROM public.favorite_titles
    WHERE user_id = NEW.user_id AND media_type = NEW.media_type
  ) >= 5 THEN
    RAISE EXCEPTION 'favorite_titles limit reached (max 5 per type)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS favorite_titles_max_5 ON public.favorite_titles;
CREATE TRIGGER favorite_titles_max_5
  BEFORE INSERT ON public.favorite_titles
  FOR EACH ROW EXECUTE FUNCTION public.favorite_titles_enforce_max();

-- A row can never switch lists: media_type and tmdb_id are fixed once saved.
CREATE OR REPLACE FUNCTION public.favorite_titles_lock_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.media_type IS DISTINCT FROM OLD.media_type
     OR NEW.tmdb_id IS DISTINCT FROM OLD.tmdb_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'favorite_titles: media_type, tmdb_id and user_id cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS favorite_titles_lock_identity ON public.favorite_titles;
CREATE TRIGGER favorite_titles_lock_identity
  BEFORE UPDATE ON public.favorite_titles
  FOR EACH ROW EXECUTE FUNCTION public.favorite_titles_lock_identity();

-- ── RLS (identical to favorite_actors) ──────────────────────────────────────
ALTER TABLE public.favorite_titles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and friends can view favorite titles" ON public.favorite_titles;
CREATE POLICY "Users and friends can view favorite titles"
  ON public.favorite_titles FOR SELECT
  USING (
    auth.uid() = favorite_titles.user_id
    OR EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
      AND (
        (f.user_id = auth.uid() AND f.friend_id = favorite_titles.user_id)
        OR (f.friend_id = auth.uid() AND f.user_id = favorite_titles.user_id)
      )
    )
  );

DROP POLICY IF EXISTS "Users can insert own favorite titles" ON public.favorite_titles;
CREATE POLICY "Users can insert own favorite titles"
  ON public.favorite_titles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own favorite titles" ON public.favorite_titles;
CREATE POLICY "Users can update own favorite titles"
  ON public.favorite_titles FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own favorite titles" ON public.favorite_titles;
CREATE POLICY "Users can delete own favorite titles"
  ON public.favorite_titles FOR DELETE
  USING (auth.uid() = user_id);

-- ── Reorder one list in a single UPDATE ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.reorder_favorite_titles(p_media_type text, p_tmdb_ids integer[])
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  UPDATE public.favorite_titles ft
  SET position = o.pos
  FROM unnest(p_tmdb_ids) WITH ORDINALITY AS o(tmdb_id, pos)
  WHERE ft.user_id = auth.uid()
    AND ft.media_type = p_media_type
    AND ft.tmdb_id = o.tmdb_id;
$$;

-- ── Remove one and compact that list's positions to 1..n ────────────────────
CREATE OR REPLACE FUNCTION public.remove_favorite_title(p_media_type text, p_tmdb_id integer)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  DELETE FROM public.favorite_titles
  WHERE user_id = auth.uid() AND media_type = p_media_type AND tmdb_id = p_tmdb_id;

  UPDATE public.favorite_titles ft
  SET position = r.rn
  FROM (
    SELECT id, row_number() OVER (ORDER BY position) AS rn
    FROM public.favorite_titles
    WHERE user_id = auth.uid() AND media_type = p_media_type
  ) r
  WHERE ft.id = r.id AND ft.position <> r.rn;
$$;

REVOKE ALL ON FUNCTION public.reorder_favorite_titles(text, integer[]) FROM public, anon;
REVOKE ALL ON FUNCTION public.remove_favorite_title(text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reorder_favorite_titles(text, integer[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_favorite_title(text, integer) TO authenticated;
