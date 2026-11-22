# Fit with Faith — iOS and backend starting point

Updated: 4 November 2026 (Europe/London)

## Purpose of this folder

This codebase is the starting point for a new iPhone app called **Fit with Faith**.
It comes from **The Full Week**, but the new product should develop its own identity,
interface, programme and backend deployment.

## Folder layout

The Fit with Faith handoff folder is deliberately simple:

```text
Fit with Faith/
  FIT-WITH-FAITH-HANDOFF.md   <- read this first
  source-code/                <- all copied iOS, web and backend source
```

When beginning implementation, open `source-code/` as the Codex workspace. Keep
this handoff at the parent level as the product and architecture brief. Paths in
the rest of this document, such as `ios-app/` or `app/api/`, are relative to
`source-code/`.

The existing code is useful because it already proves the difficult plumbing:

- SwiftUI login and workout screens.
- A real iPhone build with an ActivityKit Live Activity.
- Lock Screen and Dynamic Island controls.
- Per-set weight/repetition logging.
- A 90-second rest timer with local notifications.
- A server-backed week plan.
- Weekly progress stored in Postgres.
- Historical weight data that can support one-week, two-week and chart views.
- Recovery of exercise completion when all expected sets have been recorded.
- Normalisation of per-set entries into one exercise history series.

This document is a map for another Codex session. It explains what the code does,
where each responsibility lives, what should be retained, and what still needs to
be built for Fit with Faith.

## Fit with Faith product scope

### Required for the first meaningful version

1. **Week planner**
   - Show the whole Monday-to-Sunday programme.
   - Show each day's sessions and exercises.
   - Allow planned items to be marked complete.
   - Keep progress separated by London-time Monday week.

2. **Strength workout mode**
   - Log every set as kilograms or repetitions.
   - Start a rest period after a completed set.
   - Advance through sets and exercises.
   - Keep the existing 90-second timer, `+30 sec`, `Skip`, and `Next set` flow.

3. **Live Activity**
   - Lock Screen and Dynamic Island presentation.
   - Current exercise and set.
   - Workout elapsed time or rest countdown.
   - Interactive rest controls.

4. **Recent comparisons**
   - Show the value logged for the same exercise one calendar week ago.
   - Show the value logged two calendar weeks ago.
   - Use a dash when that exercise has no value for a requested week.
   - Never substitute a different exercise simply because it occupied the same
     programme slot.

5. **Progression charts**
   - A detail screen for each exercise.
   - Chart the exercise across multiple weeks.
   - Treat all `:set-N` keys as part of one exercise series.
   - Use a clearly defined weekly value, initially the highest valid set value.
   - Preserve kilograms and repetitions as different metrics.

6. **Completion recovery**
   - If every expected set has a valid logged value, recover the missing exercise
     completion flag.
   - Do not infer completion from old single-value records.

### Explicitly deferred

- Apple Health workout import and matching.
- Shoe progress artwork and shoe customisation.
- Wallpaper automation.
- Public-profile directory.
- ChatGPT read-only sharing links.
- AI week-plan editing.

Those systems remain in the copied web code as references. They do not need to be
part of the first Fit with Faith app and may be removed once the new app is stable.

## Technology summary

### iPhone client

- **Language:** Swift.
- **UI:** SwiftUI.
- **Minimum deployment target:** iOS 17.
- **Live Activities:** ActivityKit and WidgetKit.
- **Interactive Live Activity buttons:** App Intents.
- **Rest alerts:** UserNotifications.
- **Networking:** Foundation `URLSession` with JSON request/response bodies.
- **State management:** one `ObservableObject`, `AppModel`, injected with
  `@EnvironmentObject`.

### Backend and web application

- **Framework:** Next.js 16 App Router with TypeScript.
- **Hosting:** Vercel.
- **Database:** Neon Postgres.
- **Database access:** Drizzle ORM and `@neondatabase/serverless`.
- **Schema tooling:** Drizzle Kit and SQL migrations in `drizzle/`.
- **Validation:** handwritten validators for most routes and Zod where appropriate.
- **Authentication:** display name plus four-digit PIN, followed by an HTTP-only
  session cookie.

**This project does not use Sequelize.** Drizzle ORM is the database layer.

## High-level architecture

```text
Fit with Faith iPhone app
  SwiftUI views
       |
       v
  AppModel (screen/workout state)
       |
       +---- WorkoutActivityManager ---- ActivityKit Live Activity
       |
       +---- RestNotificationManager --- local rest notification
       |
       v
  APIClient / URLSession
       |
       | HTTPS + JSON + session cookie
       v
  Next.js API routes on Vercel
       |
       v
  Drizzle ORM
       |
       v
  Neon Postgres
```

The Swift app never connects directly to Postgres and must never contain a
database password. It calls server routes. The server authenticates the request,
validates the payload and performs database reads or writes.

## The Swift code, file by file

All current iPhone code is under `ios-app/`.

### `ios-app/FullWeek/FullWeekApp.swift`

This is the app entry point.

- Creates one `AppModel` using `@StateObject`.
- Injects it into the view tree as an environment object.
- Opens `RootView`.
- Currently forces a light colour scheme.

For Fit with Faith, this file will eventually be renamed along with the app target,
but its structure can remain.

### `ios-app/FullWeek/RootView.swift`

This is the current SwiftUI interface.

- `RootView` chooses between login and workout UI.
- `LoginView` accepts display name and four-digit PIN.
- `WorkoutHome` displays the signed-in user, week, session picker and workout.
- `ExerciseCard` displays the exercise prescription and per-set inputs.
- `RestCard` displays the in-app countdown and rest controls.
- `ReadyCard` announces the next set or workout completion.

The existing UI is intentionally small. The Fit with Faith redesign should keep
the functional bindings but can replace almost every visual decision.

The whole-week planner, comparison rows and chart navigation should be introduced
here as separate SwiftUI screens rather than making this one file grow indefinitely.
A sensible future split is:

```text
Features/
  Authentication/
  WeekPlanner/
  Workout/
  Progress/
  Settings/
DesignSystem/
Networking/
Models/
LiveActivity/
```

### `ios-app/FullWeek/AppModel.swift`

This is the orchestration layer for the existing app.

It owns:

- The downloaded dashboard.
- Loading and error state.
- The selected strength session.
- Per-set text values.
- The set of completed set keys.
- The active exercise and set.
- Rest end time and ready message.
- Live Activity and notification managers.

Important flows:

- `restoreSession()` attempts to load protected data. If the session cookie is
  still valid, the user returns directly to the app.
- `login(name:pin:)` signs in and then loads the dashboard.
- `startWorkout()` selects the first unfinished set and creates a Live Activity.
- `completeSet(exercise:setNumber:)` saves the set to the server and starts rest.
- `startRest(...)`, `addThirtySeconds()` and `skipRest()` keep the app, notification
  and Live Activity aligned.
- `becomeReady(...)` advances to the next set/exercise.

For Fit with Faith, `AppModel` should eventually be split into smaller models:

- authentication/session state;
- week planner state;
- active workout state;
- progress/history state.

The current class is still a good working reference for the workout flow.

### `ios-app/FullWeek/APIClient.swift`

This is the iPhone's backend client.

Current calls:

- `POST /api/auth/login`
- `GET /api/mobile/today`
- `POST /api/mobile/today`
- `POST /api/auth/logout`

The login response sets an HTTP-only cookie. `URLSession.shared` subsequently
sends the stored cookie to protected routes. The app cannot and should not read
the cookie value itself.

The current production base URL is hard-coded:

```text
https://the-full-week.vercel.app
```

**Do not release Fit with Faith against that URL.** Create a separate Vercel/Neon
environment, then move the base URL into build configuration so Debug, Preview
and Production can point to different servers.

The new client will need additional endpoints/models for:

- the complete week planner;
- marking non-strength tasks complete;
- one-week and two-week comparisons;
- multi-week progression series.

### `ios-app/FullWeek/Models.swift`

These `Codable` types mirror the JSON returned by the mobile route:

- `MobileDashboard`
- `MobileUser`
- `WorkoutSession`
- `WorkoutExercise`
- `APIError`

The new app should add explicit models such as:

- `WeekPlan`
- `TrainingDay`
- `TrainingTask`
- `ExerciseComparison`
- `ExerciseHistoryPoint`
- `ExerciseProgression`

Prefer versioned response shapes or additive fields so old app builds do not break
when backend fields are introduced.

### `ios-app/FullWeek/WorkoutActivityManager.swift`

This file owns the ActivityKit lifecycle.

- `start(...)` requests a new Live Activity.
- `rest(...)` changes the state to rest and supplies the countdown end date.
- `ready(...)` shows the next exercise/set.
- `complete(...)` marks the workout finished.
- `end()` dismisses the activity.

It deliberately passes absolute dates to ActivityKit instead of trying to update
the Live Activity every second. SwiftUI's timer rendering handles the countdown.

### `ios-app/Shared/WorkoutActivityAttributes.swift`

This is the shared contract between the main app and the Live Activity extension.

It contains:

- static workout attributes: title, day, start date and exercise sequence;
- dynamic content state: active exercise, set, completed exercise count, phase and
  rest end date.

The file must remain a member of both Xcode targets. If the contract changes,
update both the producer and renderer together.

### `ios-app/FullWeekLiveActivity/FullWeekLiveActivity.swift`

This is the Lock Screen and Dynamic Island UI.

- `ActivityConfiguration` connects the widget to
  `WorkoutActivityAttributes`.
- `LockScreenActivity` is the larger presentation.
- `DynamicIsland` supplies expanded, compact and minimal presentations.
- `ActivityTimer` switches between elapsed workout time, rest countdown, ready
  and complete states.
- `ActivityControls` exposes interactive buttons.

For Fit with Faith, change colours, typography and wording here while keeping the
ActivityKit state contract stable during the first redesign.

### `ios-app/FullWeekLiveActivity/WorkoutActivityIntents.swift`

These App Intents let the Live Activity react without opening the main app:

- `AddRestTimeIntent`
- `SkipRestIntent`
- `NextSetIntent`

They read the active ActivityKit state, update it and adjust the pending rest
notification. They currently do not write a set to the backend; set persistence
still happens in the main app.

### `ios-app/FullWeek/RestNotificationManager.swift`

This requests notification permission, schedules one local rest-complete alert,
cancels it when necessary and triggers success haptics while the app is active.

## Backend code, file by file

### `package.json`

Defines Next.js, React, TypeScript, Drizzle ORM, Neon and the developer commands.
The backend requires Node 22.13 or newer.

### `db/schema.ts`

The Drizzle schema maps TypeScript definitions to Postgres tables.

Important tables:

- `app_users`: account identity, hashed PIN and public-sharing flags.
- `app_sessions`: SHA-256 hashes of login session tokens and expiry dates.
- `weekly_progress`: the core planner/workout record, keyed by user and Monday
  week start.
- `health_workouts`: deferred Apple Health import data.
- `chatgpt_data_tokens`: deferred read-only data links.

The main Fit with Faith data is currently concentrated in `weekly_progress`:

```text
(user_id, week_start) primary key
completed             JSON object of task id -> boolean
notes                 JSON object of task id -> text
weights               JSON object of weight key -> string value
exercise_selections   JSON object of programme task -> selected exercise id
additional_exercises  JSON object of session -> added exercises
routine_overrides     JSON object containing moved/replaced tasks
updated_at             timestamp
```

JSONB made the prototype quick to evolve. For larger-scale analytics, consider
normalised `workout_sessions`, `exercise_sets` and `task_completions` tables.
Do not perform that migration only for aesthetic reasons: design it once the new
product's requirements and migration path are clear.

### `db/index.ts`

- Reads `DATABASE_URL` from the server environment.
- Creates a Drizzle client using Neon HTTP.
- Exposes `getDb()`.
- `ensureDatabaseSchema()` performs defensive create/alter operations.

Drizzle migrations in `drizzle/` are the preferred long-term schema history.
The defensive schema setup exists because the prototype evolved through multiple
deployments. A new Fit with Faith deployment should keep migrations authoritative.

### `lib/auth.ts`

Authentication details:

- Names are cleaned and normalised.
- PINs are validated as four digits.
- PINs are salted and hashed with `scrypt`.
- A successful login creates a random 256-bit session token.
- Only the SHA-256 hash of that token is stored in Postgres.
- The raw token is placed in a secure, HTTP-only, same-site cookie.
- Sessions currently last 30 days.

The iPhone uses the same cookie flow as the website. No database or API secret is
embedded in the app.

### `app/api/auth/*`

Registration, login and logout endpoints. These are reusable after the product
copy is renamed, but the new project should review whether a four-digit PIN is an
appropriate long-term authentication model for its intended audience.

### `app/api/mobile/today/route.ts`

This is the existing iPhone-specific API.

`GET`:

- identifies the signed-in user;
- finds the current London-time Monday week;
- reads current progress and up to 26 earlier weeks;
- constructs strength sessions from the training-plan source;
- applies selected and additional exercises;
- computes a 60% deload suggestion when appropriate;
- returns compact JSON for the Swift app.

`POST`:

- validates one set submission;
- writes `weightKey:set-N`;
- stores the highest logged set under the base weight key for compatibility;
- marks the exercise complete when the client says the final set is complete.

This route is the correct place to start the new mobile API, but its name and
response shape are now too narrow. Prefer new endpoints such as:

```text
GET  /api/mobile/week
POST /api/mobile/tasks/:taskId/completion
POST /api/mobile/sets
GET  /api/mobile/exercises/:exerciseKey/history
```

They can initially reuse the same Drizzle queries and helper functions.

### `app/api/progress/route.ts`

This is the fuller web planner API. It reads/writes completion, notes, weights,
exercise choices, added exercises and routine overrides. It also returns earlier
week rows.

Its data shape is useful when designing the complete iOS week planner.

### `lib/training-plan.ts`

This is the current programme source of truth. It defines:

- `TrainingTask`, `TrainingDay` and nutrition types;
- the base Monday-to-Sunday week;
- dated taper weeks;
- run-session helpers.

Fit with Faith should replace the programme content while retaining stable task
IDs. A task ID is part of saved data, so changing one without migration disconnects
historical completion and exercise values.

### `lib/exercise-library.ts` and `lib/exercise-data.json`

These files define the exercise catalogue, alternate choices, metrics and stable
weight keys.

`getWeightKey(taskId, exerciseId)` is important. Default exercises retain their
old task key; alternate exercises receive a compound key. That prevents one
exercise's history from being shown as another exercise's history.

### `lib/strength-progress.ts`

This file contains the two behaviours requested for Fit with Faith:

1. **Completion recovery** through `recoverCompletedStrengthExercises(...)`.
2. **Series normalisation** through `getBaseWeightKey(...)`, which strips a
   `:set-N` suffix.

`getSetCount(...)` and `getSetWeightKey(...)` are shared helpers and should be
used by both web and mobile routes rather than duplicated.

### `lib/public-profile-data.ts` and `lib/chatgpt-data-export.ts`

Although public profiles and ChatGPT sharing are deferred, these files contain
working examples of collapsing per-set values into an exercise-level weekly
series. Reuse that aggregation logic for the iOS progression endpoint instead of
inventing a subtly different rule.

## How weekly values and history work

The current key convention is:

```text
mon-push                 base/default exercise value
mon-push:set-1           first set
mon-push:set-2           second set
mon-push:set-3           third set
mon-push:0289            alternate exercise base value
mon-push:0289:set-1      alternate exercise first set
```

For charting, strip only the final `:set-N` suffix. Do not strip the alternate
exercise ID. This keeps histories for two different movements separate.

The current aggregation rule is the maximum valid set value for each exercise in
each week. This is simple and already used by history exports. The UI should label
the chart accurately, for example **Best logged set each week**.

Recommended history response:

```json
{
  "exerciseKey": "mon-push",
  "name": "Barbell Bench Press",
  "metric": "kg",
  "current": 80,
  "oneWeekAgo": 77.5,
  "twoWeeksAgo": 75,
  "series": [
    { "weekStart": "2026-10-12", "value": 72.5 },
    { "weekStart": "2026-10-19", "value": 75 },
    { "weekStart": "2026-10-26", "value": 77.5 },
    { "weekStart": "2026-11-02", "value": 80 }
  ]
}
```

Use explicit `null` for missing weeks. Do not connect a missing exercise to a
different movement or silently use the nearest earlier week.

## Completion recovery rule

The safe rule already implemented is:

- derive the expected set count from the prescription;
- require a valid value for every `weightKey:set-N` entry;
- if all exist and the task is not complete, set the task completion to true;
- apply the same logic to additional exercises;
- never use a legacy base value by itself as proof that every set was completed.

For Fit with Faith, run this recovery server-side whenever current-week progress
is loaded. That keeps web and iPhone clients consistent.

## What is already shared between web and iPhone

The current iPhone app receives the server's:

- user and week identity;
- strength programme;
- exercise selections made on the web;
- additional exercises made on the web;
- saved per-set values;
- current-week completion data;
- deload suggestion.

The current app can write set values and final-exercise completion back to the
same weekly row. The website sees those changes after it reloads.

## What Fit with Faith still needs

### Backend work

- Create a new mobile week endpoint that returns all seven days and all task types.
- Apply completion recovery to that endpoint.
- Create a dedicated set-write endpoint rather than overloading `mobile/today`.
- Create an exercise history endpoint with one-week, two-week and multi-week data.
- Centralise the weekly series aggregation so web and app use the same function.
- Decide whether the JSONB prototype schema is sufficient for launch.
- Create a fresh Neon database and Vercel project.

### Swift work

- Rename targets, schemes, display names and bundle identifiers.
- Replace the visual design and wording with Fit with Faith branding.
- Add a Monday-to-Sunday planner screen.
- Add task completion for runs, mobility and other items.
- Add comparison rows to exercise cards.
- Add an exercise progress detail screen and Swift Charts graph.
- Add loading, empty, offline and retry states for history.
- Keep the existing workout and Live Activity flow working during the redesign.

## New-project safety and setup

This copied scaffold intentionally excludes:

- `.env` files and credentials;
- `.vercel` linkage;
- `node_modules` and `.next` build output;
- Git history;
- Xcode per-user state;
- macOS `.DS_Store` files.

The destination is a source snapshot, not a Git clone. In the new folder:

1. Initialise a new Git repository.
2. Rename the app and package identifiers.
3. Create a separate Neon project/database.
4. Create a separate Vercel project.
5. set `DATABASE_URL` only in local/Vercel environment settings.
6. Run `npm install`.
7. Run the Drizzle migrations against the new database.
8. Deploy the new backend.
9. Update the iOS API base URL.
10. Configure signing for both the main app and Live Activity targets.

Do not copy the old `.env.local`, database URL, Vercel Blob token, cookies or API
tokens into a chat, source file or Git repository.

## Suggested first prompt for the next Codex session

> Work from `FIT-WITH-FAITH-HANDOFF.md`. This folder is a source snapshot of The
> Full Week and will become a separate product called Fit with Faith. Preserve the
> working SwiftUI workout, per-set logging and ActivityKit Live Activity while
> renaming the project and building the new week planner, recent comparisons and
> exercise progression chart. Do not connect the new app to The Full Week's
> production backend. First audit the copied files, propose the smallest safe
> migration sequence, and record progress in this handoff document.

## Useful validation commands

Web/backend:

```bash
npm install
npm run typecheck
npm run lint
npm run build
```

Database:

```bash
npm run db:generate
npm run db:migrate
```

iOS:

- Open `ios-app/FullWeek.xcodeproj` until it is renamed.
- Build the main app scheme for an iOS 17+ device.
- Verify login, set save, notification permission and Live Activity.
- Verify both main app and extension targets use the same development team.

