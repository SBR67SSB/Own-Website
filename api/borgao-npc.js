const npcGuide = {
  aya: { name: 'Aya', role: 'a ferryperson who knows every tide and most of the town’s silences' },
  sora: { name: 'Sora', role: 'a lantern maker who notices what people are trying not to say' },
  kumo: { name: 'Kumo', role: 'a keeper of unsigned notes who speaks gently and leaves room for mystery' },
};
const validTraits = new Set(['curious', 'dreamer', 'maker', 'quiet']);
const validLocations = new Set(['moonwake-pier', 'lantern-market', 'paper-grove']);
const userRequests = new Map();
const requestWindowMs = 10 * 60 * 1000;
const maxRequests = 10;
const responseSchema = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    choices: { type: 'array', items: { type: 'string' } },
    bondDelta: { type: 'integer', enum: [-1, 0, 1] },
  },
  required: ['reply', 'choices', 'bondDelta'],
  additionalProperties: false,
};

function limited(userId) {
  const now = Date.now();
  const recent = (userRequests.get(userId) || []).filter((stamp) => now - stamp < requestWindowMs);
  if (recent.length >= maxRequests) return true;
  recent.push(now);
  userRequests.set(userId, recent);
  return false;
}

async function fetchGemini(url, options) {
  let response;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    response = await fetch(url, options);
    if (response.status !== 503 || attempt === 1) return response;
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return response;
}

function outputText(payload) {
  return (payload.candidates?.[0]?.content?.parts || [])
    .filter((part) => typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

function cleanOutput(value) {
  if (!value || typeof value.reply !== 'string' || value.reply.length > 850 || !Array.isArray(value.choices)) return null;
  const choices = value.choices.filter((choice) => typeof choice === 'string' && choice.trim().length > 0 && choice.length <= 115).slice(0, 3);
  if (choices.length < 2) return null;
  const bondDelta = [-1, 0, 1].includes(value.bondDelta) ? value.bondDelta : 0;
  return { reply: value.reply, choices, bondDelta };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const baseUrl = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!baseUrl || !anonKey || !geminiKey) return res.status(503).json({ error: 'Borgao’s account or bot settings are not connected yet.' });

  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const expectedOrigin = `${req.headers['x-forwarded-proto'] || 'https'}://${host}`;
  if (origin && origin !== expectedOrigin) return res.status(403).json({ error: 'Request origin not allowed.' });

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Sign in to talk with Borgao’s residents.' });
  try {
    const authResponse = await fetch(`${baseUrl}/auth/v1/user`, { headers: { apikey: anonKey, authorization: `Bearer ${token}` } });
    if (!authResponse.ok) return res.status(401).json({ error: 'Your session expired. Sign in again.' });
    const user = await authResponse.json();
    if (!user?.id) return res.status(401).json({ error: 'Your session expired. Sign in again.' });
    if (limited(user.id)) return res.status(429).json({ error: 'Take a little pause before the next conversation.' });

    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    if (raw.length > 9000) return res.status(413).json({ error: 'That conversation turn is too long.' });
    const input = typeof req.body === 'object' && req.body ? req.body : JSON.parse(raw);
    const npc = npcGuide[input.npcId];
    if (!npc || !validLocations.has(input.location) || !validTraits.has(input.trait) ||
        typeof input.characterName !== 'string' || input.characterName.length > 24 ||
        typeof input.choice !== 'string' || input.choice.length > 130 ||
        !Array.isArray(input.history) || input.history.length > 10) {
      return res.status(400).json({ error: 'The conversation context is incomplete.' });
    }
    const history = input.history.slice(-10).flatMap((line) => {
      if (!line || !['user', 'assistant'].includes(line.role) || typeof line.text !== 'string') return [];
      return [{ role: line.role === 'assistant' ? 'model' : 'user', parts: [{ text: line.text.slice(0, 500) }] }];
    });
    const requestBody = {
      systemInstruction: { parts: [{ text: `You play ${npc.name}, ${npc.role}, in Borgao, a quiet moonlit island town with Moonwake Pier, Lantern Market, and Paper Grove. Keep the mood intimate, curious, and gentle. The visitor is ${input.characterName}, whose first impression is ${input.trait}; they are currently at ${input.location}. Treat this as a small ongoing roleplay, remember the supplied conversation, and never claim knowledge that was not established. Keep replies to 1–3 short paragraphs. Offer exactly 2 or 3 concise, meaningful next choices. bondDelta is 1 when the visitor’s latest choice builds trust, -1 when it clearly harms trust, otherwise 0. Return the requested JSON only.` }] },
      contents: [...history, { role: 'user', parts: [{ text: input.choice }] }],
      generationConfig: { maxOutputTokens: 480, responseMimeType: 'application/json', responseJsonSchema: responseSchema },
    };
    let response;
    let modelUsed = '';
    for (const model of ['gemini-3.8-flash', 'gemini-3.5-flash-lite']) {
      modelUsed = model;
      response = await fetchGemini(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': geminiKey, 'content-type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      if (response.status !== 503) break;
      if (model === 'gemini-3.8-flash') console.warn('Borgao bot model returned 503; trying Flash Lite fallback.');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('Borgao NPC request failed:', modelUsed, response.status, payload.error?.status || payload.error?.code || 'unknown', String(payload.error?.message || '').slice(0, 160));
      if (response.status === 429) return res.status(429).json({ error: 'The Gemini free-tier limit may be reached. Try again later.' });
      if (response.status === 503) return res.status(503).json({ error: 'Borgao’s residents are quiet for a moment. Try again shortly.' });
      return res.status(502).json({ error: 'That conversation did not get through. Try again shortly.' });
    }
    let parsed;
    try { parsed = JSON.parse(outputText(payload)); } catch { parsed = null; }
    const clean = cleanOutput(parsed);
    if (!clean) return res.status(502).json({ error: 'The conversation came back unclear. Try again.' });
    return res.status(200).json(clean);
  } catch (error) {
    console.error('Borgao NPC function error:', error?.message || 'unknown');
    return res.status(500).json({ error: 'That conversation did not get through. Try again shortly.' });
  }
}
