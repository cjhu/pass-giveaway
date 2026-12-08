# Pass giveaway

A claim page for giving away passes to a group. People pick up to 2 of each type, enter their name and phone, and see the pickup address only after a successful claim.

- **Front end:** `index.html`, served by GitHub Pages.
- **Back end:** `Code.gs`, a Google Apps Script attached to a Google Sheet. It holds the address, enforces one claim per phone/device and the stock limits, and writes each claim to the sheet.

> **Don't put your real address in this repo.** It's public. The address only goes into the copy of `Code.gs` that you paste into Apps Script.

## Setup

### 1. Back end (Google Sheet + Apps Script)
1. Go to sheets.new and name the sheet something like "Pass giveaway".
2. Open **Extensions > Apps Script**, replace everything in `Code.gs` with this repo's `Code.gs` and click **Save**.
3. Edit the `CONFIG` block at the top: **address**, **pickupNote** and the pass names/counts.
4. Click **Deploy > New deployment**. On the gear icon pick **Web app**, then set:
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy** and approve the permissions prompt. On the "unverified app" screen, click **Advanced > Go to … (unsafe)**. It's your own script.
6. Copy the **Web app URL** (ends in `/exec`).

### 2. Front end (this repo)
1. In `index.html`, replace `PASTE_YOUR_APPS_SCRIPT_URL_HERE` with that URL, then commit.
2. Go to repo **Settings > Pages > Build and deployment**: Source **Deploy from a branch**, branch **main**, folder **/ (root)**.
3. After about a minute the page is live at `https://<user>.github.io/pass-giveaway/`. That's the link to post.

Test it once yourself, then delete your test row in the sheet's **Claims** tab.

## Running it
- The **Claims** tab is your envelope list. Write the "Envelope label" column on the envelopes.
- Deleting someone's row puts their passes back up for grabs.
- After editing `CONFIG`: **Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy**. The URL doesn't change.
- When you're done: **Deploy > Manage deployments > Archive**. The script then stops answering, so nobody new can see the address. You can turn off Pages too.
