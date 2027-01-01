// Part of `npm run test:editor`: a library in which every text is an attempt to run code, shown on every page in a real browser. Nothing may run, and LAMP's own pages may need nothing that the page rules (server/guard.js) block. Setup: see editor.js.
const R=require('path').join(__dirname,'..')+'/',os=require('os'),fs=require('fs'),path=require('path');const {webkit}=require(R+'node_modules/playwright');webkit.executablePath();const h=fs.mkdtempSync(os.tmpdir()+'/xp-');process.env.HOME=h;setTimeout(()=>{console.error('FAIL  the page checks took too long');process.exit(1)},80000).unref();
(async()=>{const p=await require(R+'server').start(h+'/lamp.db',9100),B='http://127.0.0.1:'+p;
const bad=m=>{console.error('FAIL  '+m);process.exitCode=1};
const api=async(u,b)=>{const r=await fetch(B+u,b?{method:'POST',body:JSON.stringify(b)}:{});const j=await r.json();if(j.error)bad('refused '+u+': '+j.error);return j};
const X=n=>`${n}"'><img src=x onerror="window.__x=(window.__x||'')+'${n} '"><script>window.__x='${n}'</script>`;
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
const s=(await api('/api/songs',{title:X('title'),author:X('author'),key:'G',tempo:'90',timesig:'4/4',tags:X('tag'),ccli:X('ccli'),body:'{c: Verse 1}\n[G]'+X('line')+'\n\n{c: '+X('sec')+'}\n[<b>]b\n{tr: '+X('tr')+'}'})).id;
const pr=(await api('/api/pres',{title:X('ptitle'),slides:[{text:X('ptext')},{w:960,h:X('ph'),bgc:X('bgc'),els:[{t:'box',x:X('ex'),y:1,w:50,h:50,rot:X('rot'),paras:[{al:X('al'),ls:X('ls'),runs:[{t:X('run'),sz:X('sz'),c:X('c'),f:X('font')}]}]}]}]})).id;
const m=(await (await fetch(B+'/api/media?scope=media&name='+encodeURIComponent(X('mname')+'.png'),{method:'POST',body:PNG})).json()).id;
const sv=await api('/api/services',{name:X('svc').slice(0,200),day:'2030-01-06',open:true,items:[{t:'head',title:X('head')},{t:'song',id:s,title:X('it'),band:X('band'),bandIn:{'Verse 1':X('bin')}},{t:'pres',id:pr,title:X('ip')},{t:'media',id:m,title:X('im')},{t:'timer',title:X('tim'),mins:5}]});
await api('/api/msg/quick',{list:[X('quick')]});await api('/api/remote/setup',{on:true,md:true});const pin=(await api('/api/remote/setup'));
const b=await webkit.launch(),c=await b.newContext({viewport:{width:1400,height:860}}),out=new Map();
await c.addInitScript(()=>{addEventListener('securitypolicyviolation',e=>console.log('CSP|'+e.effectiveDirective+'|'+e.blockedURI+'|'+String(e.sample||'').slice(0,60)+'|'+(e.sourceFile||'').split('/').pop()+':'+e.lineNumber))});
const open=async(u,f)=>{const g=await c.newPage();g.on('console',x=>{const t=x.text();if(/^CSP\|/.test(t)){const k=u+' '+t.slice(0,170);out.set(k,(out.get(k)||0)+1)}});g.on('pageerror',e=>bad('error on '+u+': '+e.message.slice(0,160)));await g.goto(B+u);await g.waitForTimeout(900);if(f)await f(g);const x=await g.evaluate(()=>window.__x);if(x)bad('code ran on '+u+': '+x);return g};
await api('/api/go',{songId:s});
const pages=[await open('/output.html'),await open('/stage.html'),await open('/screen.html?id=main')];
const rem=await open('/remote.html',async g=>{await g.fill('#pin',pin.pin);await g.waitForTimeout(800)});pages.push(rem);
pages.push(await open('/stage.html#md='+pin.mdPin));
pages.push(await open('/lights.html',async g=>{await g.click('[data-a=example]');await g.waitForTimeout(400);await g.evaluate(n=>{const w=new WebSocket('ws://'+location.host);w.onopen=()=>{w.send(JSON.stringify({type:'part',part:'lights',do:{add:{lib:'plain/rgb',name:n}}}));w.send(JSON.stringify({type:'part',part:'lights',do:{look:{id:'verse',name:n}}}))}},X('light'));await g.waitForTimeout(400);for(const m of ['looks','show','setup','room']){await g.click('#rail [data-m='+m+']');await g.waitForTimeout(150)}}));
const op=await open('/operator.html',async g=>{for(const v of await g.$$eval('#rail [data-v]',l=>l.map(x=>x.dataset.v))){await g.evaluate(v=>document.querySelector('#rail [data-v="'+v+'"]').click(),v);await g.waitForTimeout(250)}});pages.push(op);
for(const o of [{presId:pr},{slide:1},{mediaId:m},{timer:{title:X('tt'),mins:3}},{songId:s}]){await api('/api/go',o);await api('/api/msg',{text:X('msg'),to:['main','phones'],secs:0});await new Promise(r=>setTimeout(r,500))}
await op.evaluate(id=>edit(id),s);await op.waitForTimeout(500);
for(const g of pages){const x=await g.evaluate(()=>window.__x);if(x)bad('code ran on '+g.url()+': '+x)}
for(const [k,n] of out)bad(n+'x blocked: '+k);if(!process.exitCode)console.log('  ok  text from the library never runs as code, on any page');try{fs.rmSync(h,{recursive:true,force:true})}catch{}process.exit()})().catch(e=>{console.log(e);process.exit(1)});
