# UniFyle participant app

The mobile app participants use with UniFyle (TMIS). In the app, participants can:

- join organizations with an invitation code;
- register for activities;
- check in to sessions by QR code;
- open materials;
- send session feedback, reentry plans and outputs;
- get their certificates;
- message the organization.

The app is built with Expo SDK 58, React Native and Expo Router. All its data comes from the UniFyle server in `../TMIS/server`, through the `/api/mobile` endpoints. That server's `README.md` describes them in its "Mobile app (participant) API" section.

## Contents

- [Running it](#running-it)
- [Test accounts and codes](#test-accounts-and-codes)
- [How the app is organized](#how-the-app-is-organized)
- [What still needs work](#what-still-needs-work)
- [Testing checklist](#testing-checklist)
- [Test results](#test-results)

## Running it

1. **Start the server.** You need its `.env` file from the team; don't commit it.

   ```bash
   cd ../TMIS/server
   npm install
   npm run dev        # API on port 8000
   ```

   The first time, run `npm run db:setup`. It creates the tables and the sample data.

2. **Start the app.**

   ```bash
   npm install
   npx expo start     # then press a for the Android emulator
   ```

The app finds the server by itself during development, so you don't set an address. It tries these computers:

- the computer running Metro;
- `10.0.2.2`, which is how the Android emulator reaches your computer;
- `localhost`.

On each one it tries ports 8000, 5000, 3000, 8080 and 4000, and uses the first one that answers `/api/health`. To set the address yourself, copy `.env.example` to `.env.local` and fill in `EXPO_PUBLIC_API_URL`.

On a real phone, the phone and the computer must be on the same Wi-Fi, and the computer's firewall must allow port 8000.

### Commands

| Command | What it does |
|---|---|
| `npx expo start` | Development server |
| `npx tsc --noEmit` | Type check |
| `npx expo lint` | Lint (see the note about the folder name under [What still needs work](#what-still-needs-work)) |
| `npx expo install <package>` | Add a package with the version that matches the SDK. Always use this instead of `npm install <package>`. |

See `AGENTS.md` for the project rules. The main ones:

- Routes live in `src/app/`.
- Never edit `android/` or `ios/` by hand.
- Check the Expo SDK 58 docs before using any Expo API.

## Test accounts and codes

These come from the server's seed data (`seedMobile.js`). The dates are relative to the day you seed. To move the sample activities back around today, stop the server and run `npm run db:reset-mobile` in `TMIS/server`.

| Account | Email | Password |
|---|---|---|
| Sample participant | `ronaldrichards@gmail.com` | `Participant-2026` |
| Staff of the sample agencies (web console) | see `TMIS/server/components/scripts/seedMobile.js` | `Unifyle-Demo-2026` |

What the sample participant already has:

- membership in PRRI, MAES, PCA and BFAR;
- an invitation waiting from DA-BAR;
- lost access to LHCB.

| Code | Where to type it | What happens |
|---|---|---|
| `WMSU-3XT1` | Workspaces, then **+** | Joins WMSU and asks for a participant category |
| `DARFO9-4K7Q`, `DOST9-8M2P`, `ATI9-5R6D` | Workspaces, then **+** | Joins that agency |
| `OLD-0001` | Workspaces, then **+** | Refused: the code expired |
| `PRRI-BW01` | Register on a PRRI activity | Registers for an upcoming activity |
| `DOST9-FP04` | Register | Refused: the activity is full or belongs to an agency you haven't joined |
| `RUB-1021` and others | Check-in tab, "Type the session code" | Checks in, if the session's window is open. Each session's code is in its details. |

## How the app is organized

```
src/
  app/                 screens (Expo Router). org/[agencyId]/ is one organization, with its own tabs
  components/          shared UI: activity tabs, forms, cards, sheets, certificate view
  lib/
    api.ts             finds the server, keeps the sign-in tokens (SecureStore), sends requests, refreshes tokens
    resource.ts        useResource(path): server data cached in memory and on the phone, refreshed on focus
    files.ts           opens, shares and saves offline the files from the server
    types.ts           the shapes the server answers with
  store/
    AppStore.tsx       the signed-in participant: state, organizations, notifications, offline check-in queue
    Settings.tsx       text size (kept on the phone)
```

- **Data flow.** Screens read data with `useResource('/api/mobile/...')`. An action that changes something (feedback, an output, a registration) sends a request. The server answers with fresh data, and `setResource` or `invalidate` updates every screen that shows it.
- **Offline.** Screens show the last copy saved on the phone. Check-ins scanned without a connection are queued and sent when the phone is back online.
- **Login.** Tokens come from `POST /api/users/login` with `client: "mobile"`. A token that has expired is refreshed by itself. If the session ends, the app goes back to the sign-in screen.

## What still needs work

The app is connected to the real server and was tested on the Android emulator (Expo Go) and in the browser on December 3, 2026. See [Test results](#test-results) for what was checked and what is left. The lists below run from most to least important.

### Must fix before others use it

- [ ] **Test on a real phone.** The emulator run covered most screens (see [Test results](#test-results)); camera scanning, photo/video uploads and certificates still need a real device.
- [x] ~~Wrong help text about passwords.~~ The Help center now says to ask the organization to reset it.
- [ ] **No password reset by email.** The "Forgot password?" sheet tells people to ask their organization. A real reset needs an email service on the server.
- [ ] **Temporary passwords are not forced to change.** Someone whose password was reset by staff gets `mustResetPassword: true`, but the app doesn't ask them to choose a new one. Add a screen after sign-in that calls `POST /api/users/change-password`.
- [ ] **Release builds need HTTPS.** Android blocks plain `http://` in release builds. Before building for other people, host the server on HTTPS and set `EXPO_PUBLIC_API_URL`. Self-discovery is for development only.
- [ ] **Outdated Expo packages.** `npx expo install --check` reports `expo` 58.0.25 (expected ~58.1.1), `expo-network` and `expo-router`. Run `npx expo install --fix`, then test again.

### Should fix

- [ ] **No push notifications.** Notifications only update when the app opens, on pull-to-refresh, or when the phone comes back online. An open chat checks for new messages every 5 seconds. Push needs `expo-notifications`, a development build and server support.
- [ ] **Only check-ins work offline.** Feedback, reentry plans, outputs, registering and messages need a connection. Reentry plans can be saved as a draft on the phone.
- [ ] **A reentry draft can lose its attachment.** The attached file is kept in the phone's cache folder, which the system may clear. Copy it to the app's document folder when the draft is saved.
- [ ] **Uploads have no progress bar and can't be resumed.** Photos, files and videos are sent as base64 inside JSON, which is heavy for 20 MB videos on slow connections. Uploading as multipart form data (`File.upload` / `UploadTask` in `expo-file-system`) would be lighter.
- [ ] **Settings do nothing yet.** The notification switches and the language row (`src/app/settings.tsx`) aren't saved or used. Text size works.
- [ ] **Times in saved copies go out of date.** Times like "2 hours ago" are written by the server when the data is loaded. A copy saved on the phone keeps the old wording until it refreshes.
- [ ] **Agency logos and covers are placeholders.** The app shows the agency's short name on its colour and a drawn banner. It doesn't use the logo and cover images uploaded in the web console.
- [ ] **The birth date in Profile is typed by hand** as YYYY-MM-DD. Use the same day/month/year pickers as sign-up.
- [ ] **Sharing an activity shares text only.** There are no links that open the app (`unifyle://...`).
- [ ] **No way to delete an account** from the app. Google Play and the App Store require one.
- [ ] **A pending membership can't be cancelled** from the app.
- [ ] **Chats can't be muted** in the app. The server supports it: `PATCH .../messaging/:gid { muted }`.

### Web only

- [x] ~~Organization pages were wider than the screen in the browser~~, which hid form footers. Cause: the hidden copy of each tab label (used to measure it) stuck out past the screen edge. It is now clipped.
- [ ] **The active tab shows no label in the browser**, only its icon. The label's width is measured with `onTextLayout`, which React Native Web doesn't support. Android is fine.

### Development setup

- [ ] **`npx expo lint` fails in this folder because of its name.** The parentheses in "Capstone Project (Incognito)" break the tool that resolves the `@/` imports, so every file reports "Unable to resolve path". The code is fine: lint is clean when run from a path without parentheses. Rename the folder, or lint through a link without parentheses.
- [ ] **No automated tests.** Start with `src/lib` (finding the server, refreshing tokens, the offline queue) and the forms.
- [ ] **Metro can serve an old copy of a file.** Once during testing a change to `src/components/forms.tsx` never reached the phone, even after reloading. If a change doesn't show up, stop Metro and run `npx expo start --clear`.
- [ ] **Testing on Windows with Riot Vanguard installed.** Vanguard (Valorant's anti-cheat) can freeze the Android emulator. Close it (and reboot if needed) before testing. See [Emulator notes](#emulator-notes).
- [ ] **The web version is not a target.** It mostly runs, but tokens are kept in AsyncStorage instead of SecureStore, and the camera and file previews behave differently.

### Server-side gaps that affect the app

These live in `TMIS/server` (see "Known limitations" in its README):

- no email for invitations or password resets; staff invitations from the console also create no in-app notification (only the sample data has one);
- the server keeps up to 10 database connections and the Supabase pooler allows 15, so stop the server before running a seed or reset script;
- no rate limiting on sign-in;
- files are stored on the server's disk;
- the standard `/api/...` resource endpoints have no per-agency access checks.

## Testing checklist

Use the sample participant on the emulator. For each item, note what happened.

- [ ] Sign in with a wrong password, then the right one. Close and reopen the app: you should still be signed in.
- [ ] Create a new account through sign-up.
- [ ] Workspaces:
  - [ ] accept the DA-BAR invitation;
  - [ ] join with `WMSU-3XT1` and pick a category;
  - [ ] try `OLD-0001`;
  - [ ] reorder organizations;
  - [ ] leave one;
  - [ ] open LHCB under "No longer accessible".
- [ ] Organization page:
  - [ ] subscribe and unsubscribe;
  - [ ] register with `PRRI-BW01`;
  - [ ] check the About and Contact tabs;
  - [ ] tap "Message the organization".
- [ ] Activity screen:
  - [ ] open each tab;
  - [ ] open a material (PDF);
  - [ ] save it offline, turn on airplane mode and open it again.
- [ ] Check-in:
  - [ ] scan a session QR from the web console's QR check-in;
  - [ ] type a session code;
  - [ ] scan in airplane mode, turn it off, and confirm the check-in is sent.
- [ ] Feedback: rate a session you checked in to and out of that has ended; one without a check-out stays locked. Try each question type the console offers.
- [ ] Reentry plan: save a draft, close the app, reopen, then submit with a document.
- [ ] Outputs:
  - [ ] upload a photo from the camera;
  - [ ] upload a photo from the library;
  - [ ] upload a file and a short video;
  - [ ] remove one.
- [ ] Certificates: open the released certificate of the completed PRRI activity and save or share the file.
- [ ] Messages: send a message, reply from the web console, and confirm it shows up in the app within a few seconds.
- [ ] Profile: edit your details, change and remove the photo, change the password, sign out.
- [ ] Stop the server while the app is open: screens should still show saved data and clear error messages.

## Test results

Tested on December 3, 2026 on an Android emulator (Android 8.1 image, Expo Go 58, phone time zone Asia/Manila) against the local server and the shared database, signed in as the sample participant.

**Works on Android**

- Sign-in, Workspaces, notifications and their unread count.
- Accepting the DA-BAR invitation: it joins, and the notification changes to "You joined DA-BAR" and is marked read.
- Leaving an organization: the confirmation dialog shows, Cancel keeps it, Leave removes it.
- The organization tabs (Home, My activities, Check-in, To-do), including opening a tab for the first time.
- Check-in by session code: check in, check out, "already checked out", and "Check-in for … closed at 4:30 PM" for a closed session.
- Offline check-in: with Wi-Fi and data off it is saved on the phone ("1 check-in saved on this phone"), and it is sent with the phone's time once back online.
- The server refuses a check-in that was saved offline more than 72 hours ago.
- Reentry plan: required fields are checked, then the plan is submitted and To-do shows "Submitted".
- To-do shows "N of M attended sessions rated".
- The QR scanner screen opens.

**Fixed during testing**

- Opening an organization tab you hadn't visited yet crashed the app.
- "Leave organization" and "Remove" did nothing in the browser (React Native's `Alert` doesn't work on web). They now use `src/lib/confirm.ts`.
- Choosing an activity on the Check-in tab didn't close the "Choose activity" sheet on Android.
- The check-in success message was drawn below the content of the Check-in tab, so it couldn't be seen. It now shows at the bottom of the screen for 4 seconds.
- On Android, the header of the full-screen forms (reentry plan, feedback, outputs) was under the status bar.
- In the browser, every organization page was wider than the screen, so forms were cut off on the right and their buttons hidden.

**Not tested yet**

- Scanning a real QR code with the camera, and uploading photos, files and videos (they need a camera or files on the device).
- Feedback forms, certificates (open, save, share), messages, profile editing, sign-up.
- A real phone on Wi-Fi, and iOS.

### Emulator notes

- If `npx expo start --android` picks a dead emulator, open the app yourself: install Expo Go for SDK 58 with `adb install`, then run `adb shell am start -a android.intent.action.VIEW -d exp://10.0.2.2:8081 host.exp.exponent`.
- Start the emulator in the Philippine time zone so check-in windows match: `emulator -avd <name> -timezone Asia/Manila`.
- To test check-in outside a session's hours, add a session for the current time in the web console (Activity, then Sessions), and run `npm run db:reset-mobile` afterwards to clean up.
