# Life in Borgao

A moonlit shared-world website. Visitors can make a character account, choose a first-impression trait, wander three places, talk with AI residents, keep a private journal, see who is online, leave notes, and work together on a small town event.

## What it uses

- Plain HTML, CSS, and browser JavaScript modules served by Vercel.
- Supabase Auth for email/password accounts and persistent sign-in.
- Supabase Postgres with Row Level Security for public character cards and world traces, plus private character state and journal.
- Supabase Realtime for the shared update feed and online presence.
- Gemini 3.8 Flash for resident conversations, with Gemini 3.5 Flash-Lite as a 503 fallback.

Passwords are handled by Supabase Auth. The app stores character data and short NPC conversation histories in Supabase. Only character names, traits, places, and notes appear to other signed-in players. NPC prompts are sent to Gemini. With the Gemini unpaid tier, submitted prompts and responses may be used to improve Google products; avoid sensitive writing.

## Set up the shared world

1. Create a Supabase project.
2. In that project's SQL Editor, run the full contents of `supabase/schema.sql`. It creates public character cards, private character state, shared notes and event contributions, access rules, and Realtime publication.
3. In Supabase project settings, copy the project URL and the **publishable/anon key**. Do not use a `service_role` key.
4. In Vercel project settings, add these Production environment variables:
   - `SUPABASE_URL` — the project URL
   - `SUPABASE_ANON_KEY` — the publishable/anon key
   - `GEMINI_API_KEY` — your Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)
5. In Supabase Auth URL configuration, set your live Vercel site as the Site URL and add it to the allowed redirect URLs.
6. Commit and push the site to the connected GitHub repository, or redeploy from Vercel after saving the environment variables.

The free Gemini tier depends on project eligibility and is rate-limited. Supabase Auth may require email confirmation depending on your project's Auth settings. The first sign-up may therefore ask the player to confirm their email before signing in.

## Files

- `index.html` — Life in Borgao, account entry, map, residents, notes, and live feed.
- `js/borgao.js` — Supabase account, character, map, private journal, NPC, shared event, feed, and presence behavior.
- `api/config.js` — returns only the public Supabase URL and anon key to the browser.
- `api/borgao-npc.js` — verifies the Supabase session, then securely asks Gemini for an NPC response.
- `supabase/schema.sql` — database tables and Row Level Security policies.
- `styles.css` — shared night-sakura visual design and world layout.

## Add a place or resident

Update the `locations` and `npcs` maps in `js/borgao.js`. Keep location IDs in sync with the allowed values in `supabase/schema.sql`. Add any new resident persona to `npcGuide` in `api/borgao-npc.js` and add their card to `index.html`.
