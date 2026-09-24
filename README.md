# Altered YYC League Scheduler

A small website for planning a season of Altered TCG league events.

- **Players** open the link and enter a name and a 4–8 digit PIN. Then they tap every date and time they could play: *Available*, *If needed*, or *Not available*. They can come back and change their answers any time with the same PIN.
- **You (the organizer)** see a heat map of who can make each slot, and can tap any slot to see names. A *Suggest schedule* button picks the best dates spaced about two weeks apart. You can adjust the picks by hand and then publish. The published schedule appears at the top of the page for everyone, with an *Add to calendar* button.

It costs nothing to run. The page is hosted on **GitHub Pages**, and the data goes into a **Google Sheet** that you own. Players don't need an account.

```
players' browsers ──▶ GitHub Pages (index.html, app.js)
                           │
                           ▼
              Google Apps Script web app ──▶ your Google Sheet
```

## Try it first (no setup)

Open `index.html` in a browser. With no `apiUrl` in `config.js`, the site runs in **demo mode**: data is saved only in that browser, and the organizer key is `demo`. This lets you try the whole flow before setting anything up.

## Set it up for real (about 15 minutes)

### 1. Create the Google Sheet backend

1. Create a new Google Sheet, for example "Altered League Availability".
2. In the sheet, open **Extensions → Apps Script**.
3. Delete the starter code. Paste in the contents of [`apps-script/Code.gs`](apps-script/Code.gs), then save.
4. Click the gear icon (**Project Settings**). Under **Script properties**, add:
   - Property: `ADMIN_KEY`
   - Value: a password only you know. This is your organizer key.
5. Go back to the editor, choose `setup` from the function dropdown, and click **Run**. Google will ask you to authorize the script. Accept it. The script only accesses this one spreadsheet. This creates the `Responses` and `Schedule` tabs.
6. Click **Deploy → New deployment**, then click the gear and choose **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
7. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

### 2. Point the site at it

Edit `config.js` and paste the URL:

```js
apiUrl: 'https://script.google.com/macros/s/XXXXXXXX/exec',
```

In the same file, check the season dates, blackout dates, and weekly time slots.

### 3. Publish the site

1. Commit and push to the repo's default branch.
2. On GitHub, open **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, select the default branch and `/ (root)`, and save.
3. After a minute, the site is live at `https://<your-username>.github.io/Altered-YYC-league/`. Share that link with your players.

## Running the season

1. Share the link and ask everyone to submit by a deadline.
2. Open **Group results**, scroll to **Organizer tools**, and unlock with your `ADMIN_KEY`.
3. Click **Suggest schedule**. You can set the number of events and the minimum and maximum days between them. The suggestion counts "if needed" as half a player.
4. Tap any slot in the grid to see who can make it, and **Add to schedule** or **Remove** as needed.
5. Add the venue and an optional message, then click **Publish schedule**.

You can publish again at any time if plans change.

## Changing things

| I want to… | Do this |
|---|---|
| Change the season dates | `seasonStart` / `seasonEnd` in `config.js` |
| Skip a date (holiday, store closed) | Add it to `blackoutDates` |
| Offer different days/times | Edit `slots`. Don't rename a slot's `id` after players have responded, or their answers for it will disappear. |
| Change the organizer key | Change `ADMIN_KEY` in Apps Script → Project Settings → Script properties |
| See or export the raw data | Open the Google Sheet (`Responses` tab) |
| Reset a player's forgotten PIN | Delete their response in Organizer tools and have them resubmit |

If you edit `Code.gs` later, redeploy it: **Deploy → Manage deployments → Edit → Version: New version**. This keeps the same URL.

## Good to know

- Everyone with the link can see who marked which dates. That's intentional, since it helps players coordinate. The site doesn't collect emails.
- The PIN only stops people from overwriting each other's answers. It's not strong security, so players shouldn't reuse an important PIN.
- Times are local, with no time zone attached. The calendar file uses whatever time zone the player's calendar is set to.

## Development

No build step. The site is plain HTML, CSS, and JavaScript.

```sh
node tests/apps-script.test.js   # tests the Apps Script backend against a fake Sheet
```
