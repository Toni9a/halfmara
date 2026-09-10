# The Full Week iOS wallpaper shortcut

## Current production shortcut

The signed shortcut is `shortcuts/Update Full Week Wallpaper.shortcut`. It uses
only first-party Apple actions and does not depend on Actions or iOS 26.

It securely downloads the finished wallpaper from:

`https://the-full-week.vercel.app/api/wallpaper/live?offset=0`

The request includes the existing private The Full Week token as a bearer
header. The endpoint combines the saved blue base wallpaper with today's live
trainer, plate, exercise list, and completion state. Requests without a valid
token return `401`.

During import, paste the private token when prompted. The shortcut then runs:

1. **Get Contents of URL** — securely downloads today's complete PNG.
2. **Set Wallpaper Photo** — applies it to the Home Screen without a preview.
3. **Show Notification** — confirms the refresh.

For yesterday instead, duplicate the shortcut and change the final URL query
from `offset=0` to `offset=-1`.

Create a **Time of Day** personal automation at `00:05`, select **Run
Immediately**, and run **Update Full Week Wallpaper**. Run the shortcut manually
after checking off exercises if an immediate refresh is wanted.

The app now has two phone-sized PNG endpoints:

- `/api/wallpaper/preview` is public and uses URL parameters. It is safe for
  designing and testing the Shortcut, but it is not connected to an account.
- `/api/wallpaper/today` reads the signed-in user's live progress. It works when
  opened in the same browser session, but iOS Shortcuts does not reliably share
  Safari's HTTP-only login cookie.

## Test the wallpaper layout now

Open:

`https://the-full-week.vercel.app/api/wallpaper/preview?day=wed&done=wed-run,wed-goblet`

Supported preview parameters:

- `day`: `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, or `sat`
- `done`: comma-separated task IDs
- `date`: optional `YYYY-MM-DD`

## Build the first Shortcut

1. In Shortcuts, create a shortcut named **Update Full Week Wallpaper**.
2. Add **URL** and paste the preview URL above.
3. Add **Get Contents of URL** using `GET`.
4. Add **Set Wallpaper Photo** and use the result from **Get Contents of URL**.
5. Turn **Show Preview** off so the wallpaper changes without another tap.
6. Choose the Lock Screen, Home Screen, or both.

To refresh every morning:

1. Open **Automation** in Shortcuts and create a **Time of Day** automation.
2. Set it to `00:05`, repeating daily.
3. Add **Run Shortcut** and select **Update Full Week Wallpaper**.
4. Turn off **Ask Before Running** if that option is available on the installed
   iOS version.

Run the same shortcut manually after marking a task complete to refresh on
demand. iOS does not offer a dependable way for a website to trigger a Shortcut
silently, so the next useful automation is a home-screen Shortcut button or a
personal automation tied to opening/closing the site.

## Secure account connection needed next

Do not put the four-digit login PIN in the Shortcut URL. A four-digit PIN has
only 10,000 possibilities and URLs can appear in logs and browser history.

The production design should use a separate, revocable wallpaper token:

1. Add a `wallpaper_tokens` table with `id`, `user_id`, `token_hash`,
   `created_at`, `last_used_at`, and optional `revoked_at`.
2. Add an authenticated **Create Shortcut link** button in account settings.
3. Generate a random 32-byte token once, store only its SHA-256 hash, and place
   the raw token in the Shortcut's `Authorization: Bearer …` header.
4. Let `/api/wallpaper/today` accept that bearer token, look up its owner, and
   return the account's current agenda image.
5. Add **Revoke Shortcut access** so a lost or shared phone can be disconnected
   without changing the user's PIN.
6. Rate-limit failed token requests and keep the PNG response `private,
   no-store`.

Once that token flow exists, the Shortcut only needs its URL changed from
`/preview` to `/today` and the bearer header added. Its 00:05 automation and
wallpaper action stay the same.
