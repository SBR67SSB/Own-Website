# SBR67

A responsive site in a lo-fi night-sakura style, with a home page and individual story pages. It uses plain HTML, CSS, and small JavaScript modules. There is no build step; Vercel serves the files directly.

## Main files

- `index.html` — SBR67 home, soundscape, moon, stars, scene switcher, hidden console, and story list.
- `stories/_template.html` — copy this to create each story page.
- `styles.css` — shared visual system and responsive layout.
- `script.js` and `js/` — small modules for theme, atmosphere, audio, interactions, and the branching-story engine.
- `404.html`, `favicon.svg`, and `og-image.png` — not-found page and sharing assets.

## Write an interactive story

1. Copy `stories/_template.html` to a new file such as `stories/first-night.html`.
2. Give the page a unique `data-story-id`, then write each scene in a section with `data-story-node="scene-id"`. Set the reader's `data-start-node` to the first scene.
3. Add choices with `data-choice`. A button can move to another scene with `data-next="scene-id"`. Choices can change shared story flags with `data-set="key=value"` or remove one with `data-clear="key"`.
4. Link to a scene in another story with an anchor and `data-choice`. Use `data-requires="key=value"` to lock a choice until an earlier story sets that flag.
5. Add a link to your new file inside `.story-list` in `index.html`, then commit the new and changed files to GitHub.

The included Platform Nine and Lantern Room stories show the shared-flag connection. In the template, replace the example story-index link with the other story page you want to connect. Progress and choices save in the visitor's browser. The **Reset choices** button clears the saved story world on that device.

## Ambient audio

The home page synthesizes a quiet pad and filtered noise with the Web Audio API after the visitor presses **AMBIENCE OFF**. It makes no external audio request. Hover plucks only sound while ambience is enabled.

## Deployment

Upload the current site files to GitHub and commit. Vercel will redeploy from the connected repository. The Open Graph image uses `/og-image.png`; for fully portable social previews, replace that path in the meta tags with the full production URL once your Vercel domain is settled.

## Live AI continuations

Each interactive story page now has an optional **Live AI Story** panel. Press **Begin a live continuation**, then choose what happens next. The generated thread is saved in that visitor's browser and can set a small set of shared flags used by the existing stories. **Clear live thread** removes only that generated branch; **Reset choices** clears the whole shared story world.

The browser sends story context to `api/continue-story.js`, which calls Gemini 3.8 Flash. The API key stays in Vercel's server environment and is never included in the page. Create a key in [Google AI Studio](https://aistudio.google.com/app/apikey), then set `GEMINI_API_KEY` in the Vercel project settings for Production and redeploy. Free-tier access and quotas depend on project eligibility and can change; when a quota is reached, the story pauses until access returns. With the Gemini unpaid tier, submitted prompts and responses may be used to improve Google products, so don't send private or sensitive writing. The function also limits request size and has a best-effort per-IP limit on each warm instance; that in-memory limit is not a durable global quota.

To enable this on a new story page, copy the Live AI Story `<section>` from `stories/_template.html`. Keep its `data-live-*` attributes. The page also needs a unique `data-story-id`; the backend currently accepts `last-light` and `lantern-room`, so add a new ID to the allowlist in `api/continue-story.js` if you add another story. Shared AI flags are deliberately limited there to the existing Platform Nine / Lantern Room story world.

When ready, upload the changed files and the new `api/` directory to the connected GitHub repository and commit them. Vercel will deploy the function with the static site. If you already added the key before the function existed, it should be available after this deployment; environment variable changes made later need another deployment.
