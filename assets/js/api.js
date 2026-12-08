const API = (function(){
  var token = localStorage.getItem('dp3_token') || '';
  function setToken(t) { token = t || ''; if (t) localStorage.setItem('dp3_token', t); else localStorage.removeItem('dp3_token'); }
  function getToken() { return token; }

  async function call(action, payload, opts) {
    payload = payload || {};
    payload.action = action;
    if (token && !payload.token) payload.token = token;
    var url = APP_CONFIG.API_URL;
    try {
      var res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // text/plain hindari preflight GAS
        body: JSON.stringify(payload)
      });
      var json = await res.json();
      if (!json.ok) {
        if (json.code === 401) { setToken(''); throw new Error('Sesi berakhir. Silakan login ulang.'); }
        throw new Error(json.error || 'API error');
      }
      return json.data;
    } catch (e) {
      throw e;
    }
  }
  return { call, setToken, getToken };
})();
