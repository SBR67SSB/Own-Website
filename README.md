# SBR67

A responsive, single-page site in a lo-fi night-sakura style. It uses plain HTML, CSS, and small JavaScript modules. There is no build step; Vercel serves the files directly.

## Main files

- `index.html` — SBR67 home, soundscape, moon, stars, scene switcher, and hidden console.
- `styles.css` — shared visual system and responsive layout.
- `script.js` and `js/` — small modules for theme, atmosphere, audio, and interactions.
- `404.html`, `favicon.svg`, and `og-image.png` — not-found page and sharing assets.

## Ambient audio

The home page synthesizes a quiet pad and filtered noise with the Web Audio API after the visitor presses **AMBIENCE OFF**. It makes no external audio request. Hover plucks only sound while ambience is enabled.

## Deployment

Upload the current site files to GitHub and commit. Vercel will redeploy from the connected repository. The Open Graph image uses `/og-image.png`; for fully portable social previews, replace that path in the meta tags with the full production URL once your Vercel domain is settled.
