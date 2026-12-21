// Operator: the Messages category (band messages and the phone remote), and the version under Settings
(() => {
  const rail = document.querySelector('#rail'), btn = document.createElement('button'), box = document.createElement('div');
  btn.dataset.v = 'msg'; btn.innerHTML = '<i>✉</i>Messages'; rail.insertBefore(btn, rail.querySelector('[data-v="settings"]'));
  box.id = 'v_msg'; box.hidden = true; document.querySelector('#v_songs').after(box);
  box.innerHTML = `<p class="m">Shown on confidence screens and musicians' phones until cleared.</p>
    <textarea id="mg_t" rows="3" maxlength="200" style="width:100%;box-sizing:border-box" placeholder="Type a message (Enter sends)"></textarea>
    <p><button id="mg_send" class="on">Send</button> <button id="mg_clr">Clear</button></p><p class="m" id="mg_now"></p>
    <p>${['Repeat chorus', 'Last time', 'Go to bridge', 'Wrap up'].map(x => `<button class="mg_q">${x}</button>`).join(' ')}</p>
    <h4>Phone remote</h4><label><input type="checkbox" id="rm_on"> Let phones control the slides</label><div id="rm_info"></div>`;
  const q = s => box.querySelector(s);
  const post = async (url, o) => (await fetch(url, { method: 'POST', body: JSON.stringify(o) })).json();
  const send = async text => { const r = await post('/api/msg', { text }); q('#mg_now').textContent = r.msg ? 'On screen: ' + r.msg : ''; };
  q('#mg_send').onclick = () => send(q('#mg_t').value.trim());
  q('#mg_clr').onclick = () => { q('#mg_t').value = ''; send(''); };
  q('#mg_t').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); q('#mg_send').click(); } };
  box.querySelectorAll('.mg_q').forEach(b => b.onclick = () => send(b.textContent));
  const remote = async o => {
    const r = o ? await post('/api/remote/setup', o) : await (await fetch('/api/remote/setup')).json();
    q('#rm_on').checked = r.on;
    if (!r.on) { q('#rm_info').textContent = ''; return; }
    const i = await (await fetch('/api/info')).json(), url = i.ips[0] ? `http://${i.ips[0]}:${i.port}/remote.html` : '';
    q('#rm_info').innerHTML = url ? `<p>PIN <b style="font-size:22px">${r.pin}</b></p><p class="m" style="overflow-wrap:anywhere">${url}</p><img alt="QR code for the phone remote" style="width:160px;background:#fff" src="/api/qr?text=${encodeURIComponent(url)}"><p><button id="rm_new">New PIN</button></p>` : '<p class="m">Connect this Mac to a network first.</p>';
    if (url) q('#rm_new').onclick = () => remote({ newPin: true });
  };
  q('#rm_on').onchange = e => remote({ on: e.target.checked });
  btn.addEventListener('click', () => remote());
  const ver = document.createElement('p'); ver.className = 'm'; document.querySelector('#std').append(ver);
  fetch('/api/info').then(r => r.json()).then(i => { ver.textContent = 'LAMP version ' + i.version; });
})();
