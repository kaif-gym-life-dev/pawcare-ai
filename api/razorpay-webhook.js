// POST /api/razorpay-webhook — Razorpay sends payment.captured / order.paid here.
// Set this URL + secret in Razorpay Dashboard → Settings → Webhooks (events: payment.captured, order.paid).
const crypto = require('crypto');



const SB_URL = process.env.SUPABASE_URL;
const SB_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WH_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
function sbFetch(path, opts = {}) {
  return fetch(`${SB_URL}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: SB_SERVICE, Authorization: `Bearer ${SB_SERVICE}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SB_URL || !SB_SERVICE || !WH_SECRET) return res.status(500).json({ error: 'Webhook config missing' });
  try {
    const raw = await readRaw(req);
    const sig = req.headers['x-razorpay-signature'] || '';
    const expected = crypto.createHmac('sha256', WH_SECRET).update(raw).digest('hex');
    const ok = expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
    if (!ok) return res.status(400).json({ error: 'Invalid webhook signature' });

    const evt = JSON.parse(raw.toString('utf8'));
    const payment = evt.payload && evt.payload.payment && evt.payload.payment.entity;
    const order = evt.payload && evt.payload.order && evt.payload.order.entity;
    const notes = (payment && payment.notes) || (order && order.notes) || {};
    const userId = notes.user_id;

    if (userId && (evt.event === 'payment.captured' || evt.event === 'order.paid')) {
      const billing = notes.billing === 'yearly' ? 'yearly' : 'monthly';
      const amount = (payment && payment.amount) || (order && order.amount) || (billing === 'yearly' ? 99900 : 9900);
      const end = new Date(Date.now() + (billing === 'yearly' ? 365 : 30) * 864e5).toISOString();
      await sbFetch('subscriptions?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId, plan: 'pro', status: 'active', billing, provider: 'razorpay',
          razorpay_order_id: order && order.id, razorpay_payment_id: payment && payment.id,
          amount_paise: amount, current_period_end: end, updated_at: new Date().toISOString()
        })
      });
      if (payment) {
        await sbFetch('payments', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ user_id: userId, razorpay_order_id: order && order.id, razorpay_payment_id: payment.id, amount_paise: payment.amount, currency: payment.currency || 'INR', status: payment.status || 'captured' })
        }).catch(() => {});
      }
    }
    return res.status(200).json({ received: true });
  } catch (e) {
    return res.status(500).json({ error: 'Webhook processing error' });
  }
}
module.exports.config = { api: { bodyParser: false } };
