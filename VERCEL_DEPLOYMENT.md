# Deploying LankaGovi on Vercel with Supabase PostgreSQL

## 1. Set up Supabase database
1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**.
3. Copy and paste the entire contents of `supabase/schema.sql` and click **Run**.
   - This creates all 13 LankaGovi tables, foreign keys, indexes, Row Level Security policies, and the 5 official Sri Lankan economic centres (no demo users).
4. Go to **Project Settings → Database → Connection parameters** and note your discrete PostgreSQL connection details (Session Pooler recommended for serverless):
   - Host (`SQL_HOST`)
   - Database name (`SQL_DB_NAME`, usually `postgres`)
   - User (`SQL_USER`)
   - Password (`SQL_PASSWORD`)

## 2. Publish on Vercel
1. Push this repository to GitHub (or import it directly in the Vercel dashboard).
2. Import the repository in [vercel.com/new](https://vercel.com/new):
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Under **Environment Variables**, add (server-side only — do **not** prefix with `VITE_`):
   - `SQL_HOST` *(your Supabase pooler host)*
   - `SQL_PORT` *(`5432`)*
   - `SQL_USER` *(your Supabase pooler user)*
   - `SQL_PASSWORD` *(your Supabase database password — keep private)*
   - `SQL_DB_NAME` *(`postgres`)*
   - `SQL_SSL` *(`true`)*
   - `SQL_SSL_CA` *(optional: Supabase root CA certificate if your host requires a custom CA)*
   - `ADMIN_PASSCODE` *(choose a strong private admin passcode)*
4. Click **Deploy**.

## 3. First-time Admin login
- If `ADMIN_PASSCODE` is set in Vercel, sign in via the Admin tab with that passcode.
- If left blank, click **First-time Admin setup** right after deploying to claim the single admin account (this button locks permanently once claimed).
