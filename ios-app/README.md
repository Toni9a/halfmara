# Full Week iOS companion

A deliberately small SwiftUI app for testing workout Live Activities and the 90-second rest timer against the existing Full Week account and Neon-backed API.

## Run locally

1. Open `FullWeek.xcodeproj` in Xcode.
2. Select the `FullWeek` scheme and an iPhone Pro simulator or a physical iPhone running iOS 17+.
3. For a physical device, choose your Development Team under Signing & Capabilities for both targets.
4. Run, sign in with the same display name and four-digit PIN as the website, choose a session, and tap **Start Live Activity**.
5. Enter a set load/reps and tap **Done**. The Lock Screen and Dynamic Island show the 90-second rest countdown.

The app talks only to `https://the-full-week.vercel.app`; database credentials are never bundled into the app.
