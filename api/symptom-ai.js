// POST /api/symptom-ai  (Authorization: Bearer <supabase access token>)
// Gemini enriches the rule-based triage result with plain-language guidance.
// Safety: the server forces vet-urgency wording when the rule engine says HIGH/URGENT,
// and any AI failure falls back to the rule-based result in the app. Never a diagnosis.
const SB_URL = process.env.SUPABASE_URL;
const SB_ANON = process.env.SUPABASE_ANON_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

async function supabaseUser(token) {
  const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_ANON, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return r.json();
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!GEMINI_KEY) return res.status(200).json({ fallback: true });
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (!token || !SB_URL || !SB_ANON) return res.status(401).json({ error: 'Login required' });
    const user = await supabaseUser(token);
    if (!user || !user.id) return res.status(401).json({ error: 'Invalid session' });

    const b = req.body || {};
    const ruleLevel = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(b.ruleLevel) ? b.ruleLevel : 'LOW';
    const prompt = [
      'You are PawCare AI, a pet-care guidance assistant for owners in India. You do NOT diagnose disease and you must never present a definitive diagnosis.',
      'A rule-based triage engine already classified this case as: ' + ruleLevel + '.',
      ruleLevel === 'HIGH' || ruleLevel === 'URGENT'
        ? 'Because the rule level is high/urgent, your summary MUST clearly recommend visiting a veterinarian today (urgent: immediately).'
        : 'Your guidance may include home monitoring, but clearly say when to see a vet.',
      'Pet: ' + JSON.stringify({ name: b.petName || '', type: b.petType || '', breed: b.petBreed || '' }),
      'Symptoms noticed: ' + JSON.stringify(b.symptoms || []),
      'Since: ' + (b.since || '') + ' | Appetite: ' + (b.appetite || '') + ' | Energy: ' + (b.energy || ''),
      'Owner notes (authoritative for symptoms and duration — trust the LONGER duration if notes conflict with the dropdown): ' + (b.notes || 'none'),
      'Detected duration: ' + (b.durationDays || 0) + ' day(s). Detected from notes: ' + JSON.stringify(b.detectedFromNotes || []),
      'Species rules: birds and rabbits hide illness and decline fast. An eye closed/cannot open for 2+ days, not eating, or fluffed-up/hiding in a bird or rabbit means a vet TODAY — say so clearly. Use species-appropriate words (droppings, chirping, feathers for birds; never stool/vomit diary language for birds).',
      'Reply with ONLY valid JSON (no markdown fences) in this exact shape:',
      '{"summary":"2-3 sentence plain-language explanation in simple English","actions":["3-5 practical next steps"],"causes":["possible general causes, worded as possibilities, not a diagnosis"],"watchFor":["warning signs that mean vet now"]}',
      'Keep wording empathetic, simple, and safe. Mention fresh water, rest, and not giving human medicines unless a vet advises.'
    ].join('\n');

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      })
    });
    const data = await r.json();
    const text = data && data.candidates && data.candidates[0] && data.candidates[0].content &&
      data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
    if (!text) return res.status(200).json({ fallback: true });
    const ai = JSON.parse(text.replace(/```(json)?/g, '').trim());
    if (!ai.summary || !Array.isArray(ai.actions)) return res.status(200).json({ fallback: true });
    return res.status(200).json({ ai, ruleLevel });
  } catch (e) {
    return res.status(200).json({ fallback: true });
  }
}
