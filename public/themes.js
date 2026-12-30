// Themes for songs, suggested from their own words (no AI model, no internet), and the window where they are checked before anything is saved.
// Shared by the main window and the tests.
(root => {
  // name: what else people call it | words that point to it (a word ending in * may go on; a number after = counts for more)
  const LIST = Object.fromEntries(`
Praise: worship, adoration | praise*, hallelujah=2, alleluia=2, exalt*, magnify=2, glorify=2, shout*, bless the lord=2, sing to the lord=2, clap*, dance*
Grace: mercy, forgiveness | grace=3, mercy=2, mercies=2, forgive*=2, undeserv*=2, pardon*=2, favour, favor, my chains=2, sinner*
Cross: calvary, the blood, crucifixion, good friday, lent | cross=2, calvary=3, crucified=3, nails*, thorns=2, blood=2, sacrifice*=2, lamb of god=2, wounds=2, tree
Resurrection: easter, risen | risen=3, resurrect*=3, empty grave=3, empty tomb=3, rose again=3, he is alive=3, stone was rolled=3, conquered the grave=3, grave*, tomb=2, the third day=2
Salvation: redemption, gospel, testimony | saved=2, salvation=3, redeem*=3, rescue*=2, ransom*=2, saviour, savior, set free=2, new creation=3, born again=3, lost and found=2, once was lost=3
Holy Spirit: spirit, pentecost, revival | holy spirit=4, spirit of god=3, spirit=2, breath of=2, wind=1, fire, pour out=2, fall afresh=3, revival=3, holy ghost=4
Love of God: love, god's love, wedding, marriage | love=1, loves me=3, your love=2, his love=2, beloved=2, the father's love=3, how deep=2, unfailing=2, reckless=2
Faithfulness: faithful, goodness, promises, new year, anniversary | faithful*=3, goodness=2, promise*=2, never fail*=2, morning by morning=2, unchang*=2, never change*=2, steadfast=2, always good=2
Trust: faith, courage, fear, afraid, scared, worry, worried, anxiety, anxious | trust*=3, faith=2, believe=2, fear=1, not be afraid=3, no longer afraid=3, lean on=2, hold on=1, anchor=2, storm*=1, rely=2, waters=1
Hope: comfort, encouragement, funeral, memorial, grief, bereavement, mourning | hope=3, tomorrow=2, morning comes=3, weary=1, sorrow*=1, tears=1, darkest=1, joy comes=2, waiting=1
Peace: rest, stillness | peace=3, be still=4, still my soul=4, quiet=2, calm=2, rest=2, it is well=4, stillness=3
Joy: celebration, happy | joy*=3, rejoic*=3, glad*=2, happy=2, celebrat*=3, smile=1, laughter=2
Thanksgiving: thanks, gratitude, thankful, harvest | thank*=3, grateful=3, gratitude=4, give thanks=4, harvest=2, count your=2
Surrender: dedication, commitment, offering, consecration, baptism | surrender*=4, i give you=2, my life=1, all to=1, take my=2, here i am=3, have your way=4, lay it down=3, lay down=2, follow you=2, i will follow=3, yours alone=2
Guidance: leading | lead me=4, guide*=3, shepherd=3, path*=2, footsteps=2, light to my=3, lamp=2, show me=1, direct my=3, valley=1
Creation: majesty, greatness of god | mountain*=1, ocean*=1, star*=1, heavens=1, creat*=2, oceans=1, majest*=2, creator=3, sun and moon=2, earth=1, sky=1, skies=1, universe=2, galax*=2
Holiness: holy, reverence | holy=2, holy holy=3, pure=1, purity=2, clean heart=3, refine*=2, reverence=3, awe=2, holiness=3
Healing: restoration, brokenness, sick, sickness, illness, hospital | heal*=3, broken*=2, restore*=2, wounded=2, make me whole=3, bind up=2, scars=1
Prayer: seeking god, hunger | pray*=3, seek*=2, hunger*=2, thirst*=2, draw me=3, closer=2, i need you=2, long for=2, hear my cry=3, your presence=2
Mission: evangelism, justice, outreach, sending, missionary, missionaries | nations=2, go and tell=3, send me=4, send us=4, tell the world=3, justice=3, poor=1, every tribe=2, all the world=1, proclaim=2, hands and feet=3
Communion: lord's supper, the table | communion=4, bread=3, cup=2, wine=2, table=2, remember*=1, body broken=3, broken for=2, feast=1
Christmas: advent, nativity | bethlehem=4, manger=4, christmas=4, emmanuel=3, immanuel=3, shepherds=3, angels=1, newborn=3, born=1, star of=2, noel=4, wise men=4, virgin=3
Heaven: eternity, second coming, return of christ, funeral, memorial | eternity=2, eternal=1, heaven=1, when he comes=3, come again=3, return*=1, glory land=3, forevermore=1, that day=1, streets of gold=4, home=1, face to face=3
Victory: spiritual warfare, battle, power | victor*=3, battle*=3, enemy=2, enemies=2, overcom*=3, conquer*=2, triumph*=3, armour=2, armor=2, giants=2, defeated=3, mighty=1, strongholds=3
Unity: fellowship, church, family | together=2, unity=4, one body=3, brothers=2, sisters=2, family=2, his church=3, your church=3, we are one=4`.trim().split('\n').map(l => {
    const [, name, also, words] = /^([^:]+): ([^|]*)\| (.+)$/.exec(l);
    return [name, { also: also.split(',').map(x => x.trim()).filter(Boolean), words: words.split(', ').map(w => { const [t, n] = w.split('='); return [new RegExp('(?<![a-z])' + t.replace(/\*$/, '') + (t.endsWith('*') ? '' : '(?![a-z])'), 'g'), +n || 1]; }) }];
  }));
  const plain = s => String(s || '').replace(/\{[^}]*\}|\[[^\]]*\]/g, '').toLowerCase().replace(/’/g, '\'').replace(/\s+/g, ' ');
  // up to three themes for { title, body }, the strongest first. A word sung many times counts at most three times; one in the title counts double
  function count(s) {
    const body = plain(s.body), title = plain(s.title), l = [];
    for (const [name, { words }] of Object.entries(LIST)) { let n = 0, kinds = 0; for (const [re, w] of words) { const c = Math.min(3, (body.match(re) || []).length) + 2 * (title.match(re) || []).length; if (c) { n += c * w; kinds++; } } if (n >= 5 && (kinds > 1 || n >= 6)) l.push([name, n + kinds]); }
    return l;
  }
  function suggest(s) {
    const l = count(s); l.sort((a, b) => b[1] - a[1]); return l.filter(x => x[1] >= l[0][1] * .5).slice(0, 3).map(x => x[0]);
  }
  // the theme somebody means: "the blood" is Cross
  const named = q => { const t = plain(q).replace(/^(the|our|a) /, '').replace(/s$/, ''), same = x => x.toLowerCase().replace(/^(the|our|a) /, '').replace(/s$/, '') === t; return Object.keys(LIST).find(same) || Object.keys(LIST).find(k => LIST[k].also.some(same)) || ''; };
  // for the search by meaning (meaning.js): how strongly a song has each theme, and the themes a request points to. "storm" points to Trust, "good friday" is Cross
  const scores = s => Object.fromEntries(count(s)), meant = q => {
    const t = ' ' + plain(q).trim() + ' ', o = {}; for (const [name, { also, words }] of Object.entries(LIST)) { let n = [name.toLowerCase(), ...also].some(x => t.includes(' ' + x + ' ') || t.includes(' ' + x + 's ')) ? 3 : 0; if (!n) for (const [re, w] of words) if (w > 1 && t.match(re)) n = Math.max(n, Math.min(2, w / 1.5)); if (n) o[name] = n; } return o; };
  const pure = { suggest, named, scores, meant, names: Object.keys(LIST) };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  // ---- the window: each song with its suggestions; press one to leave it out
  document.body.insertAdjacentHTML('beforeend', `<dialog id="thd"><h3>Suggest themes</h3><p class="m">LAMP read the words of your songs. Press a theme to leave it out, then Save. Themes you already have are kept.</p>
<label class="tgl"><input type="checkbox" id="th_all"><span>Also songs that already have a theme</span></label><p class="m" id="th_n" role="status"></p><div id="th_l"></div>
<div class="foot"><span class="grow"></span><button id="th_ok" class="on">Save</button><button id="th_no">Cancel</button></div></dialog>`);
  document.head.insertAdjacentHTML('beforeend', `<style>#thd{width:min(640px,94vw)}#thd h3{margin:0 0 6px}#thd p{margin:6px 0}#th_l{max-height:52vh;overflow:auto;border-top:1px solid var(--b)}
.thr{display:flex;gap:10px;align-items:center;padding:7px 2px;border-bottom:1px solid var(--b)}.thr>b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}.thr button{padding:3px 10px;border-radius:99px;font-size:12.5px;min-height:28px}.thr button:not(.on){opacity:.6;text-decoration:line-through}
#thd .foot{display:flex;gap:8px;margin-top:12px}#thd .foot .grow{flex:1}</style>`);
  const q = s => document.querySelector(s), tags = s => String(s.tags || '').split(',').map(x => x.trim()).filter(Boolean); let all = [], rows = [];
  function draw() {
    const every = q('#th_all').checked, off = new Set(rows.flatMap(r => r.t.filter(x => !x.on).map(x => r.id + x.n)));
    rows = all.filter(s => every || !tags(s).length).map(s => ({ id: s.id, title: s.title, t: suggest(s).filter(n => !tags(s).some(x => named(x) === n || x.toLowerCase() === n.toLowerCase())).map(n => ({ n, on: !off.has(s.id + n) })) })).filter(r => r.t.length);
    q('#th_n').textContent = rows.length === 1 ? '1 song has a suggestion' : rows.length + ' songs have suggestions'; q('#th_ok').disabled = !rows.length;
    q('#th_l').innerHTML = rows.map((r, i) => `<div class="thr" data-raw><b>${E(r.title)}</b>${r.t.map((x, j) => `<button data-i="${i}" data-j="${j}" class="${x.on ? 'on' : ''}" aria-pressed="${x.on}">${x.n}</button>`).join('')}</div>`).join('');
  }
  async function open() { all = await api('/api/songs/words'); rows = []; q('#th_all').checked = !all.some(s => !tags(s).length); draw(); if (!q('#thd').open) q('#thd').showModal(); }
  q('#th_all').onchange = draw; q('#th_no').onclick = () => q('#thd').close();
  q('#th_l').onclick = e => { const b = e.target.closest('button'); if (!b) return; const x = rows[b.dataset.i].t[b.dataset.j]; x.on = !x.on; b.classList.toggle('on', x.on); b.setAttribute('aria-pressed', x.on); };
  q('#th_ok').onclick = once(async () => {
    const by = new Map(); for (const r of rows) for (const x of r.t) if (x.on) by.set(x.n, [...(by.get(x.n) || []), r.id]); const each = async k => { for (const [n, ids] of by) await api('/api/songs/bulk', { method: 'POST', body: JSON.stringify({ ids, [k]: n }) }); await load(); };
    await each('add'); q('#thd').close(); if (by.size) toast(I18N.t('Themes saved. Find them under Filter in Songs.'), 0, () => each('drop'));
  });
  root.Themes = { ...pure, open };
})(typeof window === 'undefined' ? globalThis : window);
