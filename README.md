# Cockpit Nav

Mobile-first Progressive Web App for plotting and flying Elite Dangerous routes on an Android phone.

## Features

- Neutron, fleet carrier, and standard galaxy routes via a server-side Spansh proxy
- Turn-by-turn navigator with one-tap system copy
- Ship profiles and saved route progress in `localStorage`
- Installable Android PWA (`standalone` display, service worker, maskable icons)

## Run locally

```bash
npm install
npm run dev
```

The app talks to live Spansh APIs through `/api/*` so the phone never hits CORS.

## Install on Android

Open the site in Chrome, then use **Install app** or **Add to Home screen**.
