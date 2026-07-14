# SpamFighter Setup Guide

## Getting the app running

The PWA works immediately for local features (logging calls, scanning screenshots, drafting letters, AI analysis). The Hivemind community database requires a free Supabase account.

---

## Setting up the Hivemind database (5 minutes)

### 1. Create a free Supabase project
1. Go to [supabase.com](https://supabase.com) and create a free account
2. Click "New project" — pick any name (e.g. "spamfighter")
3. Wait ~2 minutes for it to provision

### 2. Run the schema
1. In your Supabase dashboard, click **SQL Editor** in the left sidebar
2. Open `supabase-schema.sql` from this folder
3. Paste the entire contents into the SQL editor
4. Click **Run** — you should see "Success"

### 3. Get your API keys
1. In your Supabase dashboard, go to **Settings → API**
2. Copy your **Project URL** (looks like `https://xxxx.supabase.co`)
3. Copy your **anon/public key** (long JWT string)

### 4. Add keys to the app
Open `js/hivemind.js` and replace the two placeholders at the top:

```js
const SUPABASE_URL = 'https://your-project.supabase.co';   // ← your URL
const SUPABASE_ANON_KEY = 'eyJ...your-anon-key...';        // ← your anon key
```

Save the file. The hivemind is now live.

---

## Deploying the app

### Option 1: Netlify (easiest, free)
1. Go to [netlify.com/drop](https://app.netlify.com/drop)
2. Drag and drop this entire `spamfighter` folder
3. Done — you get a live URL instantly

For a custom domain, go to Site Settings → Domain Management.

### Option 2: Vercel
```bash
npm install -g vercel
cd spamfighter
vercel deploy
```

### Option 3: GitHub Pages
1. Push this folder to a GitHub repo
2. Go to repo Settings → Pages → Deploy from branch (main, root)
3. Your site is live at `https://yourusername.github.io/spamfighter`

---

## Installing as a phone app (PWA)

### iPhone (iOS 16.4+)
1. Open the site in Safari
2. Tap the Share button → "Add to Home Screen"
3. Tap Add — the app icon appears on your home screen

### Android
1. Open the site in Chrome
2. Tap the three-dot menu → "Add to Home screen" (or a banner appears)
3. Tap Install

---

## File structure

```
spamfighter/
├── index.html          ← Main app (5 screens)
├── letters.html        ← Letter drafting tool
├── hivemind.html       ← Community database
├── manifest.json       ← PWA manifest
├── sw.js               ← Service worker (offline support)
├── supabase-schema.sql ← Run this in Supabase SQL editor
├── SETUP.md            ← This file
├── css/
│   └── style.css       ← All styles
└── js/
    ├── app.js          ← Main app logic
    ├── ai.js           ← Claude API calls (scanning, analysis, chat)
    ├── letters.js      ← Letter drafting AI
    ├── hivemind.js     ← Supabase hivemind client
    └── db.js           ← Local IndexedDB storage + CSV/JSON export
```

---

## Notes
- The app uses Claude's API for AI features. API calls are made client-side.  
  For production, proxy them through a server to hide your API key.
- Attorney matching is noted for a future version.
- The hivemind stores an anonymous random hash per device — no PII is collected.
