const allowedFlags = new Set([
  'silver-ticket',
  'lantern-note',
  'lantern-seen',
  'station-visited',
  'station-remembered',
]);
const destinations = new Set(['stay', 'last-light', 'lantern-room']);
const requestsByIp = new Map();
const windowMs = 10 * 60 * 1000;
const maxRequests = 8;

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['scene', 'choices'],
  properties: {
    scene: { type: 'string' },
    choices: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'action', 'setFlags', 'clearFlags', 'destination'],
        properties: {
          label: { type: 'string' },
          action: { type: 'string' },
          setFlags: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['key', 'value'],
              properties: { key: { type: 'string' }, value: { type: 'string' } },
            },
          },
          clearFlags: { type: 'array', items: { type: 'string' } },
          destination: { type: 'string', enum: ['stay', 'last-light', 'lantern-room'] },
        },
      },
    },
  },
};

function allowRequest(ip) {
  const now = Date.now();
  const recent = (requestsByIp.get(ip) || []).filter((time) => now - time < windowMs);
  if (recent.length >= maxRequests) return false;
  recent.push(now);
  requestsByIp.set(ip, recent);
  if (requestsByIp.size > 500) {
    for (const [key, times] of requestsByIp) {
      if (!times.some((time) => now - time < windowMs)) requestsByIp.delete(key);
    }
  }
  return true;
}

function cleanResult(value) {
  if (!value || typeof value.scene !== 'string' || value.scene.length > 1800) return null;
  if (!Array.isArray(value.choices) || value.choices.length < 2 || value.choices.length > 3) return null;
  const choices = [];
  for (const choice of value.choices) {
    if (!choice || typeof choice.label !== 'string' || choice.label.length > 90 ||
        typeof choice.action !== 'string' || choice.action.length > 220 ||
        !Array.isArray(choice.setFlags) || !Array.isArray(choice.clearFlags) ||
        !destinations.has(choice.destination)) return null;
    const setFlags = choice.setFlags.filter((flag) => flag && allowedFlags.has(flag.key) &&
      typeof flag.value === 'string' && flag.value.length <= 48).slice(0, 2);
    const clearFlags = choice.clearFlags.filter((key) => allowedFlags.has(key)).slice(0, 2);
    choices.push({ label: choice.label, action: choice.action, setFlags, clearFlags, destination: choice.destination });
  }
  return { scene: value.scene, choices };
}

function getOutputText(payload) {
  return (payload.candidates?.[0]?.content?.parts || [])
    .filter((part) => typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

async function fetchGeminiWithRetry(url, options, maxAttempts = 2) {
  let result;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    result = await fetch(url, options);
    if (result.status !== 503 || attempt === maxAttempts - 1) return result;
    await new Promise((resolve) => setTimeout(resolve, 600 * (2 ** attempt)));
  }
  return result;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const origin = req.headers.origin;
  const expectedOrigin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;
  if (origin && origin !== expectedOrigin) return res.status(403).json({ error: 'Request origin not allowed.' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (!allowRequest(ip)) return res.status(429).json({ error: 'A short pause is needed before the next story turn.' });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'The Gemini key is not configured on the server yet.' });

  try {
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (raw.length > 16000) return res.status(413).json({ error: 'That story turn is too long.' });
    const input = typeof req.body === 'object' && req.body ? req.body : JSON.parse(raw);
    const storyId = input.storyId === 'lantern-room' ? 'lantern-room' : input.storyId === 'last-light' ? 'last-light' : null;
    if (!storyId || typeof input.title !== 'string' || input.title.length > 120 ||
        typeof input.premise !== 'string' || input.premise.length > 400 ||
        typeof input.currentScene !== 'string' || input.currentScene.length > 2200 ||
        typeof input.choice !== 'string' || input.choice.length > 160 ||
        !Array.isArray(input.history) || input.history.length > 8 ||
        !input.flags || typeof input.flags !== 'object' || Array.isArray(input.flags)) {
      return res.status(400).json({ error: 'The story context is incomplete.' });
    }
    const flags = Object.fromEntries(Object.entries(input.flags)
      .filter(([key, value]) => allowedFlags.has(key) && typeof value === 'string').slice(0, 12));
    const history = input.history.slice(-8).map((turn) => ({
      scene: typeof turn.scene === 'string' ? turn.scene.slice(0, 1400) : '',
      choice: typeof turn.choice === 'string' ? turn.choice.slice(0, 160) : '',
    }));

    const requestBody = {
        systemInstruction: {
          parts: [{ text: `You write a quiet, cinematic interactive story for a personal indie website. Continue the existing story in the same restrained, moody style. Keep scenes to 2–4 short paragraphs, grounded and evocative, with no graphic violence or sexual content. Respect the given history and flags, and make the worlds of “The Last Light at Platform Nine” and “The Lantern Room” feel interconnected. Offer 2–3 distinct, concrete choices. Each choice needs a short label and a one-sentence action description. Set only the known flags when the choice clearly earns them: silver-ticket=kept, lantern-note=found, lantern-seen=yes, station-visited=yes, station-remembered=yes. Clear flags only when the scene clearly removes that item/state. Most destinations should be stay; use last-light or lantern-room only when the choice naturally takes the reader to that existing story page. Never claim a flag is already set unless it appears in the supplied flags. Return only a JSON object matching the requested schema.` }],
        },
        contents: [{
          role: 'user',
          parts: [{ text: JSON.stringify({
            storyId,
            title: input.title,
            premise: input.premise,
            currentScene: input.currentScene,
            chosenAction: input.choice,
            history,
            knownSharedFlags: flags,
          }) }],
        }],
        generationConfig: {
          maxOutputTokens: 650,
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
        },
      };
    let aiResponse;
    let modelUsed = '';
    for (const model of ['gemini-3.8-flash', 'gemini-3.5-flash-lite']) {
      modelUsed = model;
      aiResponse = await fetchGeminiWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      if (aiResponse.status !== 503) break;
      if (model === 'gemini-3.8-flash') console.warn('Gemini primary model returned 503; trying Flash Lite fallback.');
    }
    const payload = await aiResponse.json().catch(() => ({}));
    if (!aiResponse.ok) {
      console.error('Gemini story request failed:', modelUsed, aiResponse.status, payload.error?.status || payload.error?.code || 'unknown', String(payload.error?.message || '').slice(0, 180));
      if (aiResponse.status === 429) return res.status(429).json({ error: 'The Gemini free-tier limit may be reached. Try again later.' });
      if (aiResponse.status === 503) return res.status(503).json({ error: 'Gemini is temporarily overloaded. Wait a little, then try again.' });
      if (aiResponse.status === 401 || aiResponse.status === 403) return res.status(502).json({ error: 'Gemini did not accept the key or this project is not enabled for API access. Check GEMINI_API_KEY in Vercel and Google AI Studio.' });
      return res.status(502).json({ error: 'The story could not continue right now. Try again in a moment.' });
    }
    const text = getOutputText(payload);
    let generated;
    try { generated = JSON.parse(text); } catch { generated = null; }
    const result = cleanResult(generated);
    if (!result) return res.status(502).json({ error: 'The story reply was incomplete. Try once more.' });
    return res.status(200).json(result);
  } catch (error) {
    console.error('Gemini story function error:', error?.message || 'unknown');
    return res.status(500).json({ error: 'The story could not continue right now. Try again in a moment.' });
  }
}
