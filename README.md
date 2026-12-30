# SBR67

A responsive, static three-page site in a lo-fi night-sakura style. It uses plain HTML, CSS, and small JavaScript modules. There is no build step; Vercel serves the files directly.

## Pages and files

- `index.html` — home, soundscape, moon, stars, scene switcher, and hidden console.
- `links.html` — editable link rows.
- `archive.html` — scrapbook cards, a `/now` snapshot, and local guestbook.
- `games.html` — Sakura Catch and Moon Match.
- `styles.css` — shared responsive visual system.
- `script.js` and `js/` — small modules for theme, atmosphere, audio, interactions, guestbook, and games.
- `404.html`, `favicon.svg`, and `og-image.png` — not-found page and sharing assets.

## Ambient audio

The home page synthesizes a quiet pad and filtered noise with the Web Audio API after the visitor presses **AMBIENCE OFF**. It makes no external audio request. Hover plucks only sound while ambience is enabled.

## Guestbook storage

Guestbook entries are local to the visitor’s browser. The `guestbookStore` adapter in `js/guestbook.js` keeps storage reads and writes separate so it can later be replaced with Supabase or Firebase calls. Local entries do not sync between visitors.

## Editing and deployment

Change the placeholders directly in `links.html` and `archive.html`. Upload changed files and the whole `js/` folder to the GitHub repository; Vercel will redeploy after the commit.

The Open Graph image uses `/og-image.png`. For fully portable social previews, replace that root-relative path in the meta tags with the full production URL once your Vercel domain is settled.
