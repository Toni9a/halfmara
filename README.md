# The Full Week

A responsive weekly hybrid-training planner built with Next.js 16. It tracks
running, strength, and mobility sessions, saves progress in the browser, and can
sync that progress to a signed-in user in Neon Postgres.

## Local development

Use Node.js 22.13 or newer:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The landing screen supports account creation and login with a unique name and
four-digit PIN. Checklist progress and notes are also cached in browser
`localStorage`.

## Database sync

Accounts, remembered sessions, and progress sync use Neon Postgres with Drizzle
ORM.

1. Create or import the project in Vercel.
2. Open the project in Vercel and go to **Storage**.
3. Add **Neon Postgres** from the Marketplace and connect it to the project.
4. Pull the injected environment variables locally if needed:

   ```bash
   npx vercel env pull .env.local
   ```

5. Create the database tables:

   ```bash
   npm run db:migrate
   ```

The Neon integration supplies `DATABASE_URL`. Never commit that value.

PINs are salted and hashed with scrypt. Login sessions use random tokens stored
as hashes in the database and a secure HTTP-only browser cookie valid for 30
days. Five failed PIN attempts lock the account for 15 minutes.

## Deploy to Vercel

The project now uses standard Next.js commands and needs no custom Vercel
configuration:

```bash
npm run build
npx vercel
```

Alternatively, push the folder to GitHub and import the repository at
[vercel.com/new](https://vercel.com/new). Vercel will detect Next.js
automatically.

## Useful commands

```bash
npm run dev          # local development server
npm run lint         # ESLint
npm run typecheck    # TypeScript validation
npm run build        # production build
npm run db:generate  # generate a migration after schema changes
npm run db:migrate   # apply migrations using DATABASE_URL
```

## Main files

- `app/planner.tsx` — schedule data, checklist UI, local persistence, and sync.
- `app/auth-landing.tsx` — login and new-user interface.
- `lib/auth.ts` — PIN hashing and remembered browser sessions.
- `app/api/auth/` — registration, login, and logout endpoints.
- `app/api/progress/route.ts` — progress read/write API.
- `db/schema.ts` — Neon Postgres schema.
- `db/index.ts` — lazy, build-safe database connection.
- `app/globals.css` — visual system and responsive styles.
