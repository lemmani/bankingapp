# WakaWaka SL accounts backend (Convex)

Accounts, WhatsApp sign-in and organiser event submissions for wakawakasl.com.
The site itself stays a static site; it talks to this Convex backend from the browser (`account.js`, `admin.html`).

## How it works

| Who | Can do |
|---|---|
| Anyone (signed out) | Browse the 3D map. Cards show event names, dates and venues only. |
| Visitor | Sign in with a WhatsApp code, pick one of the 14 personas, see full event details (times, prices, flyers, calendar links). |
| Event organiser | Everything a visitor can, plus submit, edit and withdraw their own events. Events go live only after an admin approves them. Editing a live event sends it back for approval. |
| Admin | `admin.html`: approve or reject events (with a note to the organiser), attach a map pin, see all events, change roles, suspend accounts, and read the activity log. |

Sign-up is open: there is no approval for accounts, only for events.

Sign-in has no passwords:
1. The person enters their WhatsApp number.
2. A 6-digit code is sent through Whapi.
3. Entering the code signs them in.

Codes expire after 10 minutes and allow 5 tries. One code per minute and 5 per hour per number. Codes and session tokens are stored only as SHA-256 hashes. Sessions last 60 days.

### Files

- `convex/schema.ts`: tables (`users`, `otps`, `sessions`, `events`, `activity`)
- `convex/auth.ts`: request and verify WhatsApp codes, profile, sign out
- `convex/events.ts`: public pin list, member details, organiser submit/edit/withdraw, flyer upload
- `convex/admin.ts`: review, users, roles, suspension, activity, and `makeAdmin` (CLI only)
- `convex/crons.ts`: daily cleanup of old codes and sessions

## Going live

1. **Create the Convex project.** In this folder:
   ```
   npm install
   npx convex deploy
   ```
   Log in or create a free Convex account when asked. The command prints the production URL, e.g. `https://happy-animal-123.convex.cloud`.
2. **Connect the site.** Put that URL in `CONVEX_URL` at the top of `account.js` and in `URL_` near the top of the script in `admin.html`. Then push to `main`.
3. **Connect Whapi.**
   1. Create a Whapi channel linked to the WhatsApp number that will send the codes.
   2. Copy its API token.
   3. In the Convex dashboard, open **Settings → Environment Variables** and add `WHAPI_TOKEN`. Don't put it in the code or in the repository.

   The code calls `POST https://gate.whapi.cloud/messages/text` with `{ "to": "232XXXXXXXX", "body": "…" }`. Check this against your Whapi plan's docs. If your channel uses a different base URL, set `WHAPI_URL` too.
4. **Make yourself admin.** Sign in on the site once with your number, then run:
   ```
   npx convex run --prod admin:makeAdmin '{"phone":"+232XXXXXXXX"}'
   ```
   Reload, and **Open admin dashboard** appears in your account panel. You can promote other admins from the Users tab.

## Testing locally

`DEV_OTP_LOG=1` (a Convex environment variable) writes codes to the Convex logs instead of sending them on WhatsApp. Use it only on a dev deployment, never in production.

To point a local copy of the site at a dev backend, run this in the browser console on `localhost`:
```
localStorage.setItem('waka.convexUrl', 'https://<dev>.convex.cloud')
```

## Known limits

- **Built-in events are still public in the page source.** The events typed into `index.html` (the `EVENTS` list) are hidden behind sign-in on the map, but they are still readable in the page source. Organiser events are protected properly: their details come only from the backend, and only to signed-in users. Fully protecting the built-in events means moving them into Convex.
- **Phone numbers:** local Sierra Leone numbers (`076 123 456`) are turned into `23276123456`. Numbers from other countries need the `+` and country code.
