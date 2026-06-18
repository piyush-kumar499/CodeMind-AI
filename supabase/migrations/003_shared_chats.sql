-- Shared chats for public viewing via link

CREATE TABLE IF NOT EXISTS public.shared_chats (
  slug       TEXT PRIMARY KEY,
  chat_id    TEXT NOT NULL,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.shared_chats ENABLE ROW LEVEL SECURITY;

-- Owner can manage their own shared links
CREATE POLICY "Users can manage own shared chats"
  ON public.shared_chats
  FOR ALL
  USING (auth.uid() = user_id);
