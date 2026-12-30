// PawCare AI — Supabase client init (loaded before app.js)
(function () {
  window.PC = { client: null, session: null, configured: false };
  window.initCloud = function () {
    try {
      var cfg = window.PAWCARE_CONFIG || {};
      if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || String(cfg.SUPABASE_ANON_KEY).indexOf('PASTE_') === 0) return false;
      window.PC.client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      window.PC.configured = true;
      return true;
    } catch (e) { return false; }
  };
  window.pcToken = async function () {
    if (!window.PC || !window.PC.client) return null;
    var r = await window.PC.client.auth.getSession();
    window.PC.session = r.data.session;
    return r.data.session ? r.data.session.access_token : null;
  };
})();
