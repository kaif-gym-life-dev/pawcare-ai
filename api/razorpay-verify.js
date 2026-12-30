// POST /api/razorpay-verify { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// Verifies the checkout signature, then activates Pro in Supabase (service_role, server-only).
const crypto = require('crypto');

const SB_URL = process.env.SUPABASE_URL;
const SB_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RZP_KEY = process.env.RAZORPAY_KEY_ID;
const RZP_SECRET = process.env.RAZORPAY_KEY_SECRET;

function sbFetch(path, opts = {}) {
  return fetch(`${SB_URL}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: SB_SERVICE, Authorization: `Bearer ${SB_SERVICE}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SB_URL || !SB_SERVICE || !RZP_KEY || !RZP_SECRET) return res.status(500).json({ error: 'Server payment config missing (check Vercel env vars)' });
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return res.status(400).json({ error: 'Missing payment fields' });

    const expected = crypto.createHmac('sha256', RZP_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
    const ok = expected.length === razorpay_signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));
    if (!ok) return res.status(400).json({ error: 'Payment verification failed' });

    // Re-read the order from Razorpay — never trust client-sent billing/amount.
    const or = await fetch(`https://api.razorpay.com/v1/orders/${razorpay_order_id}`, {
      headers: { Authorization: 'Basic ' + Buffer.from(`${RZP_KEY}:${RZP_SECRET}`).toString('base64') }
    });
    const order = await or.json();
    if (!or.ok || order.status !== 'paid') return res.status(400).json({ error: 'Payment not completed at Razorpay' });
    const userId = order.notes && order.notes.user_id;
    const billing = order.notes && order.notes.billing === 'yearly' ? 'yearly' : 'monthly';
    if (!userId) return res.status(400).json({ error: 'Order is missing its user' });

    const end = new Date(Date.now() + (billing === 'yearly' ? 365 : 30) * 864e5).toISOString();
    const sub = await sbFetch('subscriptions?on_conflict=user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId, plan: 'pro', status: 'active', billing, provider: 'razorpay',
        razorpay_order_id, razorpay_payment_id, amount_paise: order.amount,
        current_period_end: end, updated_at: new Date().toISOString()
      })
    });
    if (!sub.ok) return res.status(502).json({ error: 'Payment ok but activation failed — webhook will retry' });

    await sbFetch('payments', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: userId, razorpay_order_id, razorpay_payment_id, amount_paise: order.amount, currency: 'INR', status: 'captured' })
    }).catch(() => {});

    return res.status(200).json({ success: true, billing, payment_id: razorpay_payment_id, current_period_end: end });
  } catch (e) {
    return res.status(500).json({ error: 'Verification error. Please try again.' });
  }
}
