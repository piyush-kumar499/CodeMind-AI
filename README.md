# CodeMind AI

CodeMind is an AI coding assistant built with React + Vite, Supabase (auth + Postgres) and Node.js serverless functions. It supports multiple OpenAI-compatible providers, its own built-in free models, chat history, sharing, and email OTP verification.

## Stack

- **Frontend:** React 19, Vite, Tailwind CSS, Zustand, React Router
- **Auth & database:** Supabase Auth + Postgres with Row Level Security
- **Backend:** Express for local development and Vercel Functions in production (`/api`)
- **Email:** Gmail SMTP through Nodemailer (no Brevo / third-party email API)
- **Deployment:** Vercel (static frontend + serverless API)

## Project layout

```
api/                     Vercel serverless entry points (one per route)
server/
  app.js                 Express app shared by local dev and Vercel
  handlers/              Auth, sharing, proxy and health handlers
  lib/                   Supabase admin client, SMTP mailer, OTP helpers
  index.js               Local dev server (Express + Vite middleware)
src/                     React application
supabase/migrations/     SQL to run in the Supabase SQL editor
vercel.json              Vercel build + SPA routing configuration
```

## 1. Database setup

In the Supabase dashboard, open **SQL Editor** and run these files in order:

1. `supabase/migrations/001_create_tables.sql`
2. `supabase/migrations/002_user_data.sql`
3. `supabase/migrations/003_shared_chats.sql`
4. `supabase/migrations/004_add_active_to_user_providers.sql`
5. `supabase/migrations/005_add_banned_to_profiles.sql`
6. `supabase/migrations/006_fix_profiles.sql`

`006` fixes the signup trigger (missing names) and backfills any users that were created without a profile.

## 2. Environment variables

Copy `.env.example` to `.env` for local development.

| Variable | Required | Where to find it |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (server only) | Supabase → Project Settings → API |
| `SMTP_USER` | Yes | Gmail address used to send OTPs |
| `SMTP_PASS` | Yes | Gmail **App Password** |
| `PLATFORM_GROQ_API_KEY` | Optional | Groq key for CodeMind's built-in free models |
| `VITE_LOCAL_LLM_BASE_URL` | Optional | Public llama.cpp / ngrok URL |

### Gmail SMTP

1. Turn on **2-Step Verification** for the Google account.
2. Open **Google Account → Security → App passwords**.
3. Create an app password named `CodeMind`.
4. Put the Gmail address in `SMTP_USER` and the 16-character app password in `SMTP_PASS`.

Do not use the normal Gmail password. Vercel allows outbound SMTP on ports **465** and **587** (port 25 is blocked); the mailer tries 465 first and falls back to 587.

Optional overrides: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM`, `SMTP_FROM_NAME`, `OTP_SECRET`.

## 3. Local development

```bash
npm install
npm run dev
```

Open <http://localhost:3001>. The Express server mounts Vite in middleware mode, so the frontend and `/api/*` routes run together.

For a production-style check:

```bash
npm run build
npm start
```

## 4. Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Vercel detects Vite automatically. Keep:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
4. Add all required environment variables from the table above (Production, Preview and Development as needed).
5. Deploy.

Or from the CLI:

```bash
npx vercel --prod
```

After deployment, verify configuration:

```
https://<your-domain>/api/health
```

The response shows whether Supabase, SMTP and the platform Groq key are configured (it never exposes secrets).

### Notes for the Supabase dashboard

- CodeMind verifies emails with its own OTP flow. You can leave Supabase's **Confirm email** setting enabled or disabled — the OTP verification endpoint confirms the auth user through the admin API before the client signs in.
- Add your Vercel domain under **Authentication → URL Configuration** if you use Supabase email templates for anything else.

## Security notes

- Password reset requires a server-signed, short-lived reset token issued only after a valid OTP. The reset endpoint cannot be called with just an email address.
- The Supabase service-role key and the platform Groq key are used only by server functions and are never included in the browser bundle.
- Rate limiting is applied per email and per IP. On serverless platforms it is best-effort per instance; OTP expiry and one-time use are enforced in the database.
