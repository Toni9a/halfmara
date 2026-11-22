# toniHealthRun (Full Week Health Sync)

**The signed Shortcut is called `toniHealthRun`.** It is in iCloud Drive → Shortcuts as `toniHealthRun.shortcut` (also on the Mac Desktop; the unsigned XML is in the gitignored `shortcuts` folder). Open it in Files on the iPhone, tap **Add Shortcut**, and paste the health sync token when asked. The Shortcut reads daily health and nutrition samples. Workout import is separate.

`toniHealthRun` replaces the older **The Full Week Health Sync** Shortcut. The only logic change is `avgHr`: it now reads **Walking Heart Rate Average**, which Health records as one sample a day, so the lookup is fast. The old version read every **Heart Rate** sample for three days and could hang for minutes.

The first live iPhone upload returned HTTP 200. The private MCP’s health and food tools both returned records for 18–20 November 2026. A successful upload shows **Sent ✓** in a Shortcuts notification.

## Before starting

1. In The Full Week, sign in and use **Connect iPhone** under **Apple Health · Private Sync** to create a health sync token. Reuse an existing token if you still have it. **Replace Connection** revokes the current iPhone token. Keep the token private.
2. In Health, check that your scale and MyNetDiary can write the measurements you want to sync. The first run requires read access for each Health sample type used. If the editor shows **Allow Access** on a Find Health Samples action, open the permission screen for that type. The weight picker is called **Weight**.
3. In Files, ensure **iCloud Drive → Shortcuts** exists. The Shortcut creates `fullweek-last-sync.txt` there on its first successful upload. The file stores only that day’s date.
4. On the iPhone, confirm the time zone is London. The date intervals below use the phone's local calendar and time zone.

## Manual build if the signed file will not import

1. Create a shortcut called **toniHealthRun**. Add a **Text** action containing the token, and rename its output `Health Token`.
2. Add **Current Date** and **Format Date**, with custom format `yyyy-MM-dd`; name the result `Today`.
3. Get `fullweek-last-sync.txt` from iCloud Drive / Shortcuts. Get its text. Add **If** that text is `Today` → **Stop This Shortcut**. Otherwise continue.
4. Add **If** Shortcut Input is `evening`. Inside, format Current Date as `HHmm`, convert it to a number, and **If** it is less than `1800`, **Stop This Shortcut**. End both If blocks. An input of `chess` continues at any time.
5. Add **Choose from Menu** with prompt `Send yesterday's health data?`. In `Not now`, add **Stop This Shortcut**. In `Yes`, continue below.
6. From Current Date, get **Start of Day**; call it `Today Midnight`. Create an empty list `Days`.
7. Add **Repeat** 3 times. For each repeat index (1, 2, 3), subtract that many calendar days from `Today Midnight` to get `Day Start`. Add one calendar day to get `Day End`. Format `Day Start` as `yyyy-MM-dd`; this is `localDate`. Use calendar-day adjustments, not a fixed number of seconds, to account for clock changes.
8. For each of the following measurements, add **Find Health Samples**. Set its type and add date filters: **Start Date is on or after Day Start** and **Start Date is before Day End**. Get **Value** from the matching samples. Confirm the picker label on your phone:

   | Health sample | Result | JSON key | Required unit |
   | --- | --- | --- | --- |
   | Weight | Sort newest first, take first | `weightKg` | kg |
   | Resting Heart Rate | Sort newest first, take first | `restingHr` | count/min |
   | Walking Heart Rate Average | Calculate Statistics → Average (one sample a day) | `avgHr` | count/min |
   | Active Energy | Calculate Statistics → Sum | `activeCalories` | kcal |
   | Dietary Energy | Calculate Statistics → Sum | `calories` | kcal |
   | Protein | Calculate Statistics → Sum | `proteinG` | g |
   | Carbohydrates | Calculate Statistics → Sum | `carbsG` | g |
   | Total Fat | Calculate Statistics → Sum | `fatG` | g |

9. If a query has no samples, omit its key or use an empty/null value; do **not** use zero. Convert each nonempty result to the required unit before constructing the request. Do not sum overlapping samples from multiple sources without first checking whether Apple Health has already deduplicated them; review the first day's totals against Health.
10. Build a dictionary with `localDate` and the available values, and add it to `Days`. End Repeat. Build the outer dictionary `{ "days": Days }`.
11. Add **Get Contents of URL**: URL `https://the-full-week.vercel.app/api/health/daily`; method POST; request body JSON set to the outer dictionary; headers `Authorization: Bearer ` followed by the Health Token variable and `Content-Type: application/json`.
12. Read `processed` from the response dictionary. The API returns this count when it accepts the upload. Use **If Dictionary Value has any value**. On success, overwrite `Shortcuts/fullweek-last-sync.txt` with `Today` and show `Sent ✓`. If the request fails, keep the existing marker so the Shortcut can retry.
13. End the Yes menu and the menu. Run once manually with input `chess`, inspect the three dates and totals, approve Health access and network access, and compare the results with the app. Then rerun to confirm the marker prevents another prompt. Testing requires the API to be deployed first.

## Automations

Both automations run `toniHealthRun`.

1. **Chess:** Shortcuts → Automation → the Chess automation (**App → Is Opened**, Chess). Its **Run Shortcut** action runs **toniHealthRun** with input `chess`. Choose **Run Immediately** and turn **Notify When Run** off if offered.
2. **Evening apps:** the second App → Is Opened automation (WhatsApp, Instagram, Safari, Messages; adjust as desired). Its **Run Shortcut** action runs **toniHealthRun** with input `evening`, Run Immediately, Notify When Run off.

**Moving from the old Shortcut:** after importing `toniHealthRun`, open each existing automation and change its Run Shortcut action from The Full Week Health Sync to toniHealthRun (keep the inputs `chess` and `evening`). Run toniHealthRun once manually, tap **Yes**, and confirm **Sent ✓** appears within about 10 seconds. Then delete The Full Week Health Sync. If the old Shortcut is deleted first, the automations lose their target.

**Known gaps:** These instructions and the error path have not been verified on your device. Shortcuts availability, exact picker labels, aggregations and duplicate-source behaviour require a live device test. No automatic workout or run sync is included.

## Change log

- 22 Nov 2026: `avgHr` now reads **Walking Heart Rate Average** (one sample per day) instead of every **Heart Rate** sample. Reading every heart-rate sample for three days made the Shortcut hang for minutes and gave unrealistic all-day averages.
- 22 Nov 2026: Rebuilt and signed as a new Shortcut, **toniHealthRun**, with the Walking Heart Rate Average change. All other logic is unchanged. Both automations now point to it, and the old The Full Week Health Sync Shortcut is retired.
