-- ============================================================
-- 006: make the signup trigger resilient and backfill profiles
-- ============================================================
-- The original trigger inserted NULL names when the signup metadata was
-- missing. Because first_name / last_name are NOT NULL, that made signUp fail
-- with "Database error saving new user" and left users without a profile.
--
-- Run this after 001-005 in the Supabase SQL editor.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  fallback_name TEXT;
BEGIN
  fallback_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'first_name', ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'User'
  );

  INSERT INTO public.profiles (id, first_name, last_name, email, email_verified)
  VALUES (
    NEW.id,
    fallback_name,
    COALESCE(NEW.raw_user_meta_data ->> 'last_name', ''),
    NEW.email,
    false
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for auth users created while the trigger was broken.
INSERT INTO public.profiles (id, first_name, last_name, email, email_verified)
SELECT
  u.id,
  COALESCE(
    NULLIF(u.raw_user_meta_data ->> 'first_name', ''),
    NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
    'User'
  ),
  COALESCE(u.raw_user_meta_data ->> 'last_name', ''),
  u.email,
  (u.email_confirmed_at IS NOT NULL)
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
  AND u.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;
