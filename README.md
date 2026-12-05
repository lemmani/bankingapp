# Freetown 3D Map

An interactive 3D map of Freetown, Sierra Leone, built with three.js. It shows the city's real terrain, streets, buildings and coastline, plus low-poly 3D models of the beaches, parks, landmarks, ferries and event venues, and Lungi airport across the estuary. Pick a day from the calendar to see only the venues with events that day, or jump to any place from the locations menu; hover a pin to see its events, or tap it for details. Events come from the Milli On The Move flyer (Nov 2026 – Jan 2027); the `EVENTS` list in `index.html` holds them.

Live site: https://lemmani.github.io/freetown-3d-map/

## Run it locally

- Mac/Linux: run `start-mac-linux.command`. Windows: run `start-windows.bat`. Both serve this folder at http://localhost:8000.
- Or run `python3 -m http.server 8000` in this folder and open http://localhost:8000.
- **Add to calendar:** each upcoming event has an *Add to calendar* button (opens the iPhone or Android calendar, with reminders the day before and 2 hours before) and a *Google Calendar* link. The calendar files live in `cal/`; after changing `EVENTS` in `index.html`, run `node tools/events.js` to rebuild them (this also refreshes the search-engine event list in `index.html` and `sitemap.xml`).
- **Day and night:** the map switches to dark mode at 6 pm and back to light mode at 6 am, on the visitor's own clock (the interface, sky, sea, clouds and lighting all change).
- Opening `index.html` directly also works: the data is bundled in `data/bundle.js` (regenerate it with `python3 tools/bundle.py`).

## What's where

- `index.html`: the app (map, camera, pins, floating date/category nav, place card).
- `landmarks.js`: the 3D landmark models. `LANDMARK_SCALE` at the top sets their size.
- `LANDMARKS.md`: how each model is placed and sized, with sources.
- `data/`: terrain, buildings, roads, trees and landmark locations.
- `tools/`: scripts that rebuild `data/` (see `tools/README.md`).
- `lib/three.min.js`: three.js.

Map data © OpenStreetMap contributors via Overture Maps (ODbL). Elevation: AWS Terrain Tiles.

## Domain and SEO

- Site address: **https://www.wakawakasl.com/** (GitHub Pages, `gh-pages` branch, with a `CNAME` file holding `www.wakawakasl.com`).
- DNS at GoDaddy: `CNAME` record `www` → `lemmani.github.io`; four `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (so `wakawakasl.com` redirects to `www`).
- SEO: title and description with the catch phrase *All of Freetown's events in one place*, canonical URL, Open Graph / Twitter share card (`images/og-image.jpg`), schema.org `Event` list (generated), `sitemap.xml`, `robots.txt`, icons in `images/icons/` and `site.webmanifest`.
