# The Full Week — Codex handoff

Updated: 24 September 2026 (Europe/London)

## What this project is

The Full Week is a private weekly fitness planner built with Next.js 16 App Router. It is deployed on Vercel at `https://the-full-week.vercel.app`, uses Neon Postgres for persistent data, and uses a private Vercel Blob store for each user's chosen wallpaper background.

The core programme is Monday–Sunday and combines running, football, strength, mobility, stretching, and APT work. The visual language is editorial cream/black with generous whitespace and a responsive mobile layout.

## Authentication and persistence

- New users register with a unique display name and a four-digit PIN.
- Login creates a 30-day HTTP-only browser session.
- PINs are stored as scrypt hashes; session tokens are stored as SHA-256 hashes.
- Repeated failed logins temporarily lock the account.
- Planner state is saved in browser storage and synchronized to the signed-in user's Neon record.
- No API tokens or database credentials belong in frontend code.

Relevant files:

- `app/auth-landing.tsx`
- `lib/auth.ts`
- `app/api/auth/*`
- `db/schema.ts`
- `db/index.ts`
- `app/api/progress/route.ts`

## Planner and frontend work completed

- The weekly schedule and checklist are implemented in `app/planner.tsx`.
- Friday is considered complete when either football or the Zone 2 run is selected.
- The dashboard shows the shoe and strength plate together on desktop and remains responsive on mobile.
- Shoe progress fills from left to right.
- The shoe points down toward 45 degrees as completion reaches 100%.
- A sparkle/light animation runs at 100% completion.
- Default shoe artwork and genuine alternate colour assets are available; users can also select/upload their own shoe.
- The interactive weight plate lists the exercises for the selected strength session and reflects completion.
- Strength exercises now have an information button with an animated technique guide, equipment, target muscles, and concise steps mapped from `hasaneyldrm/exercises-dataset`.
- Exercise GIFs retain the required visible Gym Visual attribution. The user confirmed they hold the necessary media rights.
- Users can optionally log a weight in kilograms for each exercise. Weights are scoped to the current week, cached in the browser, and synchronized to Neon with progress and notes.
- Per-set logging now marks the exercise complete when its final set is completed. On progress load, fully populated current-week set logs safely recover a missing exercise-completion flag; legacy single-weight entries are never used for this inference.
- Public profiles and the ChatGPT data feed collapse per-set keys into one exercise series using that week's highest logged set, rather than displaying each set as a separate exercise.
- Every strength slot now shows a specific exercise name in both the overview and daily checklist. Generic labels such as `PUSH`, `PULL`, and `ARMS` are no longer presented as the movement name.
- Each mapped strength exercise has three same-pattern or same-muscle choices. `ALTERNATE ↻` cycles the choice from the overview or the daily checklist and saves it for the current week.
- Weight values are stored separately for each exercise alternative while retaining the old task-ID keys for default exercises, so pre-alternatives weight data remains visible.
- The strength dashboard shows the recorded weight for the same exercise from the previous calendar week and two weeks ago. Missing entries are shown as a dash rather than borrowing another movement's weight.

Relevant files:

- `app/planner.tsx`
- `app/shoe-customizer.tsx`
- `app/adizero/*`
- `app/weight-session-dashboard.tsx`
- `app/weight-session.module.css`
- `lib/exercise-library.ts`
- `lib/exercise-data.json`
- `drizzle/0003_gifted_unicorn.sql`
- `drizzle/0004_unusual_bucky.sql`
- `app/globals.css`
- `public/shoes/*`
- `public/plates/*`

`lib/training-plan.ts` is the programme source of truth. Keep task IDs stable unless intentionally migrating saved data.

## Half-marathon taper (7–20 September 2026)

- The dated two-week taper supplied by Toni is implemented in `lib/training-plan.ts`.
- The planner automatically selects the taper for week keys `2026-09-07` and `2026-09-14`, then returns to the normal programme after race week.
- Every day includes the supplied run/rest prescription, reduced gym work, daily calorie and carbohydrate ranges, and the fixed 165–180 g protein / 65–75 g minimum fat guidance.
- Day detail views show nutrition targets and the taper-specific checklist. The strength dashboard uses the reduced exercise prescriptions and correct kg/reps metric.
- Apple Health matching recognises the taper run distances, including the 21.1 km race on 20 September.
- Public profiles show the current taper split immediately even before the user creates the current week's first progress row. Nutrition targets remain private.
- The Lock Screen agenda uses the same dated training-plan source, so the authenticated wallpaper routes automatically show the taper session, completion state, and daily calorie/macronutrient targets. After 20 September they return to the normal programme with the site.

## London Marathon block (28 December 2026 to 25 April 2027)

- Coaching rules: Tuesday is the hard run and the only jumps; heavy legs Wednesday; Thursday back work and holds are two sets; Saturday long run (32 km at most); Sunday is rest. Runs and lifts on the same day are separate sessions, about 6 hours apart. Threshold is 4:40–4:50 /KM. Each week's `tue` sets the session and a total that must fit its warm-up, reps and cool-down.
- Earlier days can be reopened and finished: Today has a button to the day before, and PREVIOUS/NEXT cross weeks. `/api/progress?week=YYYY-MM-DD` reads and saves an earlier marathon week; without `week` it means this week. An earlier week shows nothing until the database has answered, so an empty browser cannot overwrite it.
- `lib/marathon-plan.ts` holds the weekly distances, daily sessions and progressions. `getTrainingWeek` picks it up by week key, then returns to the normal programme after race week.
- Tasks carry a `group` (prep, run, gym, back, stretch) and runs carry a planned `km`. Heavy legs are on Wednesday after the easy run. toni does not want legs on the same day as the hard run (Tuesday).
- `app/today-panel.tsx` replaces the intro during the block. `app/task-checklist.tsx` is the grouped tick list shared with the day view.
- Task titles and details appear on public profiles, so keep them to the exercise itself.
- Isometric holds (`<day>-iso-*`, plus `<day>-sideplank`) and plyometric drills (`<day>-plyo-*`) are logged per set in `weights` as `<taskId>:set-N` in the task's `log.unit` (sec, reps or m), with an optional held weight at `<taskId>:load`. Weighted sets can carry reps at `<weightKey>:set-N:reps`. Anything that reads `weights` as loads must skip `isSetExtraKey` and `isDrillKey`.
- The private feed returns those as `kind` (strength, isometric, plyometric), `metric`, `sets[].value`, `sets[].reps` and `loadKg`. Drill logs stay off public profiles.
- `POST /api/health/history` accepts `replaceSplits: true`, which overwrites only the saved splits of runs already stored under the same ID.

## View-only public profiles

- Public sharing is opt-in and disabled by default for every account.
- Signed-in users can open `SHARE` in the account header, enable a public profile, copy its link, or make it private again.
- `/profiles` is the public profile directory and `/profiles/[slug]` is the shareable view-only profile.
- Public pages show the latest day-by-day gym/run split, completion status for every planned task, manual run/cardio completion, recent weekly completion, logged exercise weights/reps, exercise technique GIFs, and imported run date/type/distance/duration with progression charts.
- The base programme now lives in `lib/training-plan.ts` so the signed-in planner and public profile use the same schedule. Public splits also apply the week’s exercise alternatives, added exercises, and AI routine moves/replacements.
- Notes, PINs, session/API tokens, calories, heart-rate data, match metadata, source-app details, and raw Health payloads are never queried for public pages.
- Public profile slugs are generated on the server and kept unique. Disabling sharing immediately removes the profile from the directory and makes its URL return 404.

Relevant files:

- `app/profiles/*`
- `app/profile-sharing.tsx`
- `app/api/profile-sharing/route.ts`
- `lib/public-profile-data.ts`
- `drizzle/0007_public_profiles.sql`

## Read-only ChatGPT data access

- Signed-in users can open `SHARE` and create a revocable read-only data link for another ChatGPT conversation.
- The secret is a 256-bit random token. Only its SHA-256 hash is stored in Neon; replacing a link immediately revokes the previous one.
- `GET /api/chatgpt-data/[token]` returns structured JSON covering weekly plans and completion, exercise weight/repetition history, and imported workouts/runs.
- Optional query parameters support `section`, `from`, `to`, `exercise`, and `limit` filters so an assistant can request smaller views.
- The feed excludes PINs, login/session/API tokens, private notes, and raw Health payloads. It is marked no-store and no-index.

Relevant files:

- `app/api/chatgpt-data/*`
- `lib/chatgpt-data-access.ts`
- `lib/chatgpt-data-export.ts`
- `app/profile-sharing.tsx`
- `db/schema.ts`
- `db/index.ts`

## Apple Health workout import

The website side is implemented:

- Secure token-authenticated POST endpoint for Shortcut uploads.
- Persistent imported workouts in Neon.
- Duplicate protection.
- Matching by date/type/distance/duration.
- Clear matches automatically complete planned tasks; uncertain matches need confirmation.
- Imported workout UI shows source, duration, distance, calories, average heart rate, and maximum heart rate.
- Matches can be corrected or removed manually.

Relevant files:

- `app/api/health/token/route.ts`
- `app/api/health/workouts/route.ts`
- `app/api/health/workouts/[id]/route.ts`
- `app/health-sync-panel.tsx`
- `lib/health-auth.ts`
- `lib/health-workouts.ts`
- `docs/apple-health-sync.md`

Apple Health/Shortcuts is paused for now. On the user's current iOS version, the Shortcuts Health actions expose Walking + Running Distance but not a usable Workouts query. The distance-proxy test successfully created a workout import, but it can include the whole day's walking distance and lacks duration/calories/heart-rate detail. Do not remove this work; return to it when the user upgrades iOS or a better Health action is available.

## Dynamic wallpaper system

The server can render today's agenda over the user's wallpaper. The preferred flow is:

1. The user manually runs the Shortcut and immediately chooses a background from Photos.
2. The Shortcut uploads that image securely to Vercel.
3. The server stores it privately per user in Vercel Blob.
4. The server composites the saved background with today's workout overlay.
5. The Shortcut downloads the PNG and sets the Lock Screen.
6. An automation can later pass `AUTO` to reuse the saved server background without showing the picker.

Important routes:

- `POST /api/wallpaper/background` — authenticated background upload.
- `GET /api/wallpaper/custom` — authenticated composite using the saved background.
- `GET /api/wallpaper/overlay` — transparent workout overlay.
- `GET /api/wallpaper/live` and `/today` — other rendered wallpaper variants.
- `GET /api/wallpaper/preview?date=YYYY-MM-DD` — public generic-plan preview for a chosen date; it contains no user identity or private completion data.

Relevant files:

- `app/api/wallpaper/*`
- `lib/wallpaper-background-storage.ts`
- `lib/wallpaper-agenda.ts`
- `lib/wallpaper-image.tsx`
- `lib/wallpaper-overlay-image.tsx`
- `docs/ios-wallpaper-shortcut.md`
- `scripts/build-portable-wallpaper-shortcut.mjs`

Preferred signed Shortcut:

- `shortcuts/The Full Week Wallpaper Simple.shortcut`

The Shortcut has no Mac/iCloud dependency. Its server API token is stored inside the Shortcut rather than public frontend code. It sets the Lock Screen with Show Preview disabled. On the user's iOS 18 device, Apple's Set Wallpaper action can return `com.apple.extensionKit.errorDomain error 2` on the first attempt and work on the second; this is an iOS action issue rather than a PNG path or transparency issue.

The private Vercel Blob store is linked to the project. Do not expose its read/write token or any environment-variable values.

## Deployment state

- Production URL: `https://the-full-week.vercel.app`
- Current production deployment: `dpl_HPs66PWBznGwgiUabmvhkG57E69f`
- The linked private Blob store ID is `store_exs8napccwzAyB5R`.
- The public-profile release passed TypeScript, lint, local production build, and Vercel production build checks.
- Authenticated routes correctly return 401 without a valid session/token.

## Weekly progress reset (completed)

Planner completion is now scoped to a London-time Monday week. Before this fix, completion was a single permanent map keyed only by task IDs (`mon-push`, `wed-run`, etc.), in both localStorage and the `user_progress` row. Because those IDs repeat every week, last week's completed tasks appeared completed in the new week.

The fix adds `weekly_progress`, keyed by `(user_id, week_start)`, and week-specific `full-week-v4` browser keys. Manual taps, Apple Health automatic matches, manual workout matching, and wallpaper rendering all select the appropriate weekly row. Health imports use the workout's own local date, so a late import from last week cannot complete the same task in this week. A planner left open across Sunday night reloads when the London week changes. Old `user_progress` data is retained but no longer read, making the rollout non-destructive.

Relevant new files/changes:

- `lib/week-key.ts`
- `db/schema.ts`
- `db/index.ts`
- `drizzle/0002_smiling_ultimates.sql`
- `app/api/progress/route.ts`
- `app/api/health/workouts/*`
- `app/api/wallpaper/{today,live,custom,overlay}/route.tsx`
- `app/planner.tsx`

Verification completed: London week-boundary tests, TypeScript, ESLint, local production build, Vercel production build, public site HTTP 200, and protected progress/wallpaper endpoints HTTP 401 without authentication.

## Useful commands

```bash
npm run typecheck
npm run lint
npm run build
npx vercel@latest --prod --yes
```

Never paste `.env.local`, `DATABASE_URL`, Blob tokens, session cookies, or Shortcut API tokens into chat or committed files.
