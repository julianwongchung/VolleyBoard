# VolleyBoard

Mobile-friendly volleyball scoreboard app built with Next.js, Supabase PostgreSQL, Supabase Auth, Supabase Storage, Drizzle ORM, Tailwind CSS, and Vercel.

## Local Setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Install dependencies with `corepack pnpm install`.
4. Generate or apply migrations with `corepack pnpm db:generate` and `corepack pnpm db:migrate`.
5. Start development with `corepack pnpm dev`.

Admin write actions are checked in server route handlers. Guests can read public views.

## Supabase SQL Editor

When applying `drizzle/0000_initial_volleyboard.sql` manually, paste and run the full file. Do not run a partial `create table` block unless every column line except the last item uses a comma. For example, inside `match_sets`, `set_number integer not null,` must end with a comma, not a semicolon.
