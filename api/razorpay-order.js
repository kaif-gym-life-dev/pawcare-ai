// POST /api/razorpay-order  { billing: "monthly"|"yearly" }  (Authorization: Bearer <supabase access token>)
// Creates a Razorpay order server-side. Secrets come only from Vercel env vars.
const SB_URL = process.env.SUPABASE_URL;
const SB_ANON = process.env.SUPABASE_ANON_KEY;
const RZP_KEY = process.env.RAZORPAY_KEY_ID;
const RZP_SECRET = process.env.RAZORPAY_KEY_SECRET;

async function supabaseUser(token) {
  const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_ANON, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return r.json();
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SB_URL || !SB_ANON || !RZP_KEY || !RZP_SECRET) return res.status(500).json({ error: 'Server payment config missing (check Vercel env vars)' });
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '') || (req.body && req.body.token);
    if (!token) return res.status(401).json({ error: 'Login required' });
    const user = await supabaseUser(token);
    if (!user || !user.id) return res.status(401).json({ error: 'Invalid session — please login again' });

    const billing = req.body && req.body.billing === 'yearly' ? 'yearly' : 'monthly';
    const amount = billing === 'yearly' ? 99900 : 9900; // paise: ₹999 / ₹99
    const receipt = `pawcare_${user.id.slice(0, 8)}_${Date.now()}`;

    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Basic ' + Buffer.from(`${RZP_KEY}:${RZP_SECRET}`).toString('base64')
      },
      body: JSON.stringify({
        amount, currency: 'INR', receipt, payment_capture: 1,
        notes: { user_id: user.id, email: user.email || '', billing, plan: 'pro' }
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: (data.error && data.error.description) || 'Razorpay order failed' });
    return res.status(200).json({ order_id: data.id, amount: data.amount, currency: data.currency, key_id: RZP_KEY, billing });
  } catch (e) {
    return res.status(500).json({ error: 'Could not create payment order. Please try again.' });
  }
}
