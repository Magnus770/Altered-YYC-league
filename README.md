# Altered-YYC-league

Sign-up site for the Altered 2v2 sealed New Year events in Calgary (Jan 1 and Jan 2, 1 to 5 pm).

- `index.html`: the public sign-up page, served by GitHub Pages.
- `apps-script/Code.gs`: the Google Sheet backend that stores sign-ups.

## Setup

### 1. Google Sheet (stores sign-ups)

1. Create a new Google Sheet, then open **Extensions > Apps Script**.
2. Replace the contents of `Code.gs` with `apps-script/Code.gs` from this repo, and save.
3. Choose `setup` in the function menu, click **Run**, and approve the permissions.
   This creates three tabs: **Sign-ups**, **Summary** and **Settings**.
4. Click **Deploy > New deployment**, choose **Web app**, set *Execute as* to **Me** and *Who has access* to **Anyone**, then click **Deploy**.
5. Copy the web app URL (it ends in `/exec`).

### 2. Connect the page

Put the URL in `index.html`:

```js
const API = 'https://script.google.com/macros/s/.../exec';
```

### 3. GitHub Pages

The repo has to be public for free GitHub Pages.

1. Go to **Settings > General > Danger zone > Change visibility** and make the repo public.
2. Go to **Settings > Pages**. Under *Build and deployment*, choose **Deploy from a branch**, pick the branch with `index.html` and the `/ (root)` folder, then click **Save**.
3. The site appears at `https://magnus770.github.io/Altered-YYC-league/`.

## Running the events from the Sheet

- **Sign-ups** has one row per ticket. Tick **Paid**, **In Jan 1**, **In Jan 2**, **Boosters given early** and **Gift given** as you go.
- **Summary** shows:
  - tickets sold and players each day
  - boosters needed (7 per ticket)
  - decks to build and early pickups
  - random gifts and door prizes needed
  - money expected, collected and still owed
- **Settings** lets you set:
  - a cap on spots per day; the form refuses bookings past it
  - the venue, which is shown on the page
  - whether sign-ups are open
- To change or cancel a booking, edit or delete its rows in the Sheet.
- You get an email for each new sign-up. To turn this off, set `NOTIFY = false` in the script.

If you change the script, go to **Deploy > Manage deployments > Edit**, choose **Version: New version** and click **Deploy**. This keeps the same URL.
