// POST /api/symptom-ai  (Authorization: Bearer <supabase access token>)
// Gemini analyses the free-text case in ANY phrasing/language and returns structured detection.
// Safety merge (client): final level = MAX(rule-based level, Gemini level) — AI can escalate,
// never de-escalate below the deterministic safety floor. Any failure returns a reason-coded
// fallback so the UI can show *why* instead of failing silently. Never a diagnosis.
const SB_URL = process.env.SUPABASE_URL;
const SB_ANON = process.env.SUPABASE_ANON_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const MODELS = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'];

async function supabaseUser(token) {
  const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_ANON, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return r.json();
}
function cleanStr(v, max) { return String(v == null ? '' : v).slice(0, max || 300); }
function cleanArr(v) { return Array.isArray(v) ? v.map(x => cleanStr(x, 220)).filter(Boolean).slice(0, 6) : []; }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!GEMINI_KEY) return res.status(200).json({ fallback: true, reason: 'missing_gemini_key' });
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!token || !SB_URL || !SB_ANON) return res.status(401).json({ fallback: true, reason: 'auth_not_configured', error: 'Login required' });
    const user = await supabaseUser(token);
    if (!user || !user.id) return res.status(401).json({ fallback: true, reason: 'auth_failed', error: 'Invalid session' });

    const b = req.body || {};
    const ruleLevel = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(b.ruleLevel) ? b.ruleLevel : 'LOW';
    const prompt = [
      'You are PawCare AI, a pet-care guidance assistant for owners in India. You do NOT diagnose disease and must never present a definitive diagnosis.',
      'A deterministic safety engine already classified this case as: ' + ruleLevel + '. Your job: independently analyse the owner\'s free-text notes (which may be English, Hindi transliteration/Hinglish, or mixed) and suggest your own level. Under-estimating is worse than over-estimating.',
      'Level guide: URGENT = breathing difficulty, seizure/fit/collapse, bleeding/blood, cannot urinate, poisoning signs, severe injury. HIGH = not eating, eye closed/cannot open/swollen, fluffed-up/hiding/lethargic — especially in birds/rabbits/small pets, which hide illness and decline within hours — or symptoms lasting 3+ days. MEDIUM = mild symptoms under 2 days in a normally active dog/cat. LOW = tiny, transient issue, pet otherwise normal.',
      'Pet: ' + JSON.stringify({ name: b.petName || '', type: b.petType || '', breed: b.petBreed || '' }),
      'Symptoms ticked by owner: ' + JSON.stringify(b.symptoms || []),
      'Custom symptoms typed by owner (NOT in the preset list — assess these carefully, they may be the most important clue): ' + JSON.stringify(b.customSymptoms || []),
      'Since (dropdown): ' + (b.since || '') + ' | Appetite: ' + (b.appetite || '') + ' | Energy: ' + (b.energy || ''),
      'Owner notes (authoritative — detect symptoms and duration from these even if not ticked): ' + (b.notes || 'none'),
      'Engine-detected duration: ' + (b.durationDays || 0) + ' day(s). Engine-detected symptom ids: ' + JSON.stringify(b.detectedFromNotes || []),
      'Species rules: birds/rabbits hide illness. Eye closed/cannot open 2+ days, not eating, or fluffed-up/hiding in a bird or rabbit = HIGH (vet today). Use species-appropriate words (droppings, chirping, feathers for birds).',
      'Reply with ONLY valid JSON (no markdown fences) in this exact shape:',
      '{"levelSuggestion":"LOW|MEDIUM|HIGH|URGENT","detectedSymptoms":["plain-words symptoms you detected in the notes/custom symptoms"],"durationDays":0,"summary":"2-3 sentence plain-language explanation in simple English, species-specific","actions":["3-4 practical next steps, vet-first wording when HIGH/URGENT, never suggest watch-and-wait then"],"causes":["exactly 3 species-specific possible causes, worded as possibilities, not a diagnosis — never dog/cat causes for a bird"],"watchFor":["warning signs that mean vet now"]}',
      'Keep wording empathetic, simple, and safe. Mention fresh water, rest, and not giving human medicines unless a vet advises. For eye problems: never advise forcing the eye open or home drops.'
    ].join('\n');

    let text = null, lastStatus = 0, lastMsg = '', usedModel = '';
    for (const model of MODELS) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { lastStatus = r.status; lastMsg = cleanStr(data && data.error && data.error.message, 180); continue; }
      const t = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
        data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
      if (t) { text = t; usedModel = model; break; }
      lastStatus = r.status; lastMsg = 'empty response';
    }
    if (!text) return res.status(200).json({ fallback: true, reason: 'gemini_http_' + (lastStatus || 'error'), geminiError: lastMsg });

    let ai;
    try { ai = JSON.parse(text.replace(/```(json)?/g, '').trim()); }
    catch (e) { return res.status(200).json({ fallback: true, reason: 'bad_json', modelUsed: usedModel }); }
    if (!ai || !ai.summary || !Array.isArray(ai.actions)) return res.status(200).json({ fallback: true, reason: 'incomplete_ai', modelUsed: usedModel });

    const levelSuggestion = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(ai.levelSuggestion) ? ai.levelSuggestion : ruleLevel;
    return res.status(200).json({
      ai: {
        levelSuggestion,
        detectedSymptoms: cleanArr(ai.detectedSymptoms),
        durationDays: Math.max(0, parseInt(ai.durationDays, 10) || 0),
        summary: cleanStr(ai.summary, 600),
        actions: cleanArr(ai.actions),
        causes: cleanArr(ai.causes),
        watchFor: cleanArr(ai.watchFor)
      },
      ruleLevel, modelUsed: usedModel
    });
  } catch (e) {
    const msg = cleanStr(String(e && e.message || e).split(GEMINI_KEY).join('***'), 180);
    return res.status(200).json({ fallback: true, reason: 'exception', detail: msg });
  }
};
