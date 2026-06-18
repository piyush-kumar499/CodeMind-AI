-- ============================================================
-- 1. User Settings
-- ============================================================
CREATE TABLE public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  settings JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 2. Providers (custom + defaults with fetched models)
-- ============================================================
CREATE TABLE public.user_providers (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  is_default BOOLEAN DEFAULT false,
  models JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (id, user_id)
);

-- ============================================================
-- 3. API Keys (encrypted on client before sending)
-- ============================================================
CREATE TABLE public.user_api_keys (
  provider_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_key TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (provider_id, user_id)
);

-- ============================================================
-- 4. Chats
-- ============================================================
CREATE TABLE public.chats (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT,
  pinned BOOLEAN DEFAULT false,
  folder_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (id, user_id)
);

-- ============================================================
-- 5. Chat Messages (with version tree data)
-- ============================================================
CREATE TABLE public.chat_messages (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chat_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT,
  versions JSONB DEFAULT '[]',
  active_version INT DEFAULT 0,
  regenerating BOOLEAN DEFAULT false,
  feedback TEXT,
  parent_version_context JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (id, user_id)
);

CREATE INDEX idx_chat_messages_chat ON public.chat_messages(user_id, chat_id);

-- ============================================================
-- RLS: all tables use user_id = auth.uid()
-- ============================================================
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own settings"
  ON public.user_settings FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own providers"
  ON public.user_providers FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own api keys"
  ON public.user_api_keys FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own chats"
  ON public.chats FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own messages"
  ON public.chat_messages FOR ALL USING (auth.uid() = user_id);
