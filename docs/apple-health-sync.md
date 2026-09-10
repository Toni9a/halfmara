# Apple Health sync for The Full Week

> **Status: parked on 31 July 2026.** The website receiver, persistent storage,
> duplicate protection, matching, and confirmation UI are implemented and live.
> The remaining blocker is getting full Apple Health workout records out of the
> user's current iOS version. Do not resume with the existing Actions-based
> Shortcut: the currently available Actions app requires iOS 26, and the user
> does not want to update.

## Resume here

The next option to test is **Health Exporter & Shortcuts**. Its App Store listing
states that it supports iOS 17+, exposes individual workout records as JSON,
and provides an `Export Workouts` Shortcut action. If it installs on the user's
iPhone:

1. Inspect one exported workout and save its exact JSON shape.
2. Build a replacement `Sync Workouts` Shortcut around `Export Workouts`.
3. Map its fields to the request format documented below.
4. POST the result to the existing production endpoint with the existing bearer
   token.
5. Confirm a Strava workout imports with its true duration, distance, calories,
   source, and heart-rate values where available.
6. Re-run the Shortcut and confirm the server reports the workout as a duplicate.
7. Only then recreate the Strava-close and scheduled personal automations.

If Health Exporter cannot be installed or cannot expose the required fields,
the fallback is direct Strava OAuth/API integration on the website. That avoids
Shortcuts entirely and covers Strava workouts, but it will not cover workouts
created only by Apple Watch or other Health-connected apps. A small native
HealthKit companion app remains the most complete fallback.

## What was already tested

- Native Shortcuts `Find Health Samples` on this phone did not expose the
  `Workouts` type, although Apple Health contains a Strava running workout.
- A temporary Walking + Running Distance Shortcut successfully authenticated
  and uploaded to the website.
- That proxy produced **16.77 km** while Apple Health displayed **9.2 km** for
  the day and the actual Strava workout was **7.5 km / 50 min / 846 cal**. Raw
  distance samples overlap, so summing them is not a valid workout import.
- The proxy consequently had no reliable duration, calories, source-specific
  workout identity, or workout heart-rate window. It should not be used for
  automatic completion matching.
- The generated Actions Shortcut is preserved for reference at
  `shortcuts/Sync Workouts Actions.shortcut`, but cannot run on the user's
  current iOS version.
- Existing distance test Shortcuts and XML archives are preserved under
  `shortcuts/`; they are diagnostic artifacts, not the route to ship.

The production endpoint is:

`https://the-full-week.vercel.app/api/health/workouts`

The website creates a private bearer token after the user signs in and selects
**Connect Apple Health**. The plaintext token is shown once. Only its SHA-256
hash is retained in the database.

## Request

Send a `POST` request with:

```http
Authorization: Bearer YOUR_PRIVATE_TOKEN
Content-Type: application/json
```

```json
{
  "workouts": [
    {
      "id": "optional-stable-health-identifier",
      "workoutType": "Running",
      "localDate": "2026-07-29",
      "startDate": "2026-07-29T07:10:00+01:00",
      "endDate": "2026-07-29T07:55:00+01:00",
      "durationSeconds": 2700,
      "distanceMeters": 8000,
      "activeCalories": 510,
      "sourceApp": "Strava",
      "averageHeartRate": 151,
      "maximumHeartRate": 174
    }
  ]
}
```

Distance, calories, and heart-rate values may be omitted or `null`. A successful
response contains `ok: true`, counts for imported, duplicate, matched, and
needs-confirmation workouts, and a `syncedAt` timestamp.

## Legacy native Shortcut actions (reference only)

These actions are retained as implementation reference. They cannot retrieve
workout records on the user's current iPhone because its Shortcuts app does not
offer `Workouts` under `Find Health Samples`.

The downloadable Shortcut still needs one tiny iPhone-generated workout action
export so Shortcuts Playground can use Apple's exact workout property encoding.
Until that file is supplied, the equivalent manual build is:

1. **Text** — paste the private token from the website. Rename it `API Token`.
2. **Text** — enter the production endpoint above. Rename it `API URL`.
3. **Get File from Folder** — get
   `Shortcuts/The Full Week/last-successful-sync.txt` from iCloud Drive. Set a
   missing file to continue without error.
4. **If** the file has no value:
   - **Current Date**
   - **Adjust Date** — subtract 7 days.
   - **Set Variable** — `Last Successful Sync`.
5. **Otherwise**:
   - **Get Text from Input** using the file.
   - **Get Dates from Input** using that text.
   - **Set Variable** — `Last Successful Sync`.
6. **End If**.
7. **Find Health Samples**:
   - Type is `Workouts`.
   - Start Date is after `Last Successful Sync`.
   - Sort by Start Date, oldest first.
8. **Set Variable** — `Workouts Found`.
9. **Repeat with Each** item in `Workouts Found`.
10. Inside the repeat, use **Get Details of Health Sample** for workout type,
    start date, end date, duration, distance, active calories, source, and the
    workout identifier when those choices appear on the phone.
11. **Format Date** for the workout start using custom format `yyyy-MM-dd`.
12. **Find Health Samples**:
    - Type is `Heart Rate`.
    - Start Date is on or after the workout start.
    - Start Date is on or before the workout end.
13. **Get Details of Health Sample** — `Value`.
14. **Calculate Statistics** — Average.
15. **Calculate Statistics** — Maximum.
16. Build a **Dictionary** using the JSON field names shown above. Leave the two
    heart-rate values empty when the heart-rate search has no results.
17. **Add to Variable** — add the dictionary to `Upload Workouts`.
18. **End Repeat**.
19. **Dictionary** — add key `workouts` and set it to `Upload Workouts`.
20. **Get Contents of URL**:
    - URL: `API URL`
    - Method: `POST`
    - Request Body: `JSON`
    - Header `Authorization`: `Bearer ` followed by `API Token`
    - Header `Content-Type`: `application/json`
21. **Detect Dictionary**.
22. **Get Dictionary Value** — key `ok`.
23. **If** `ok` is greater than 0:
    - **Current Date**
    - **Format Date** as ISO 8601.
    - **Save File** to
      `Shortcuts/The Full Week/last-successful-sync.txt`, overwriting the old
      file.
    - **Get Dictionary Value** — key `imported`.
    - **Show Notification** — “Uploaded [imported] new workouts.”
24. **Otherwise**:
    - **Show Alert** — “Workout sync failed. The previous sync time was kept.”
25. **End If**.

If the network request fails, Shortcuts stops before the file is overwritten,
so the same time range is retried. The server's unique dedupe key makes that
retry safe.

## Permissions and automations

Approve read access to **Workouts** and **Heart Rate** in Health, iCloud Drive
file access, notifications, and network access to `the-full-week.vercel.app`.
Strava and other recording apps must separately be allowed to write workouts
and heart rate to Apple Health.

Create these Personal Automations with **Run Immediately** enabled:

- **App** → Strava → **Is Closed** → **Run Shortcut** → `Sync Workouts`.
- **Time of Day** → 12:00 → **Run Shortcut**.
- **Time of Day** → 18:00 → **Run Shortcut**.
- **Time of Day** → 22:00 → **Run Shortcut**.

In the shortcut's details menu, choose **Add to Home Screen** for manual sync.

## Matching and correction

Clear current-week matches update the checklist automatically. Wednesday runs
between 7.2 and 8.8 km match Wednesday's 8K Zone 2 session, and Friday
football/soccer matches Friday football. Strength workouts and uncertain runs
appear as **Needs confirmation**. The website lets the user select a different
session, remove the relationship, or delete the import.

Removing a relationship does not automatically untick checklist items because
the user may have completed or manually ticked them independently.
