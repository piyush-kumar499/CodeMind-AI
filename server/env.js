import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load the repo-root .env for local development. On Vercel the variables are
// injected by the platform and this call is a no-op.
dotenv.config({ path: resolve(__dirname, '..', '.env') });
