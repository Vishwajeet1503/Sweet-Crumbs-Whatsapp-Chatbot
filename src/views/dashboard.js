// Owner dashboard: one self-contained page (no external libraries, no cost).
// NOTE: this file is a template literal, so the page below must not contain backticks or dollar-brace sequences.
module.exports = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Orders Dashboard</title>
<style>
:root{--bg:#f6f4f1;--card:#fff;--ink:#1f1a17;--mute:#6b625c;--line:#e6e0d9;--brand:#b4492d;--brand-ink:#fff;--ok:#1d7a46;--warn:#9a6700;--bad:#b3261e;--info:#1a5fb4}
@media (prefers-color-scheme:dark){:root{--bg:#16130f;--card:#201c17;--ink:#f2ece6;--mute:#a79d93;--line:#34302a;--brand:#e0714f;--brand-ink:#16130f;--ok:#4cc27d;--warn:#e3b341;--bad:#ff7b72;--info:#6cb0ff}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--line);background:var(--card);position:sticky;top:0;z-index:5}
header h1{font-size:17px;margin:0;flex:1}
button{font:inherit;cursor:pointer;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:7px 12px}
button:hover{border-color:var(--brand)}
button.primary{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
button.danger{color:var(--bad)}
button:disabled{opacity:.5;cursor:default}
main{max-width:1100px;margin:0 auto;padding:16px}
.login{max-width:360px;margin:12vh auto;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px}
.login h2{margin:0 0 6px}
.login p{color:var(--mute);margin:0 0 14px}
input,textarea{width:100%;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:9px 11px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
.stat b{display:block;font-size:22px}
.stat span{color:var(--mute);font-size:13px}
.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.bar input{flex:1;min-width:180px}
.tab.active{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.order{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px}
.row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between}
.oid{font-weight:700;font-size:16px}
.mute{color:var(--mute);font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px 18px;margin:10px 0}
.badge{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;border:1px solid currentColor}
.b-ok{color:var(--ok)}.b-warn{color:var(--warn)}.b-bad{color:var(--bad)}.b-info{color:var(--info)}.b-mute{color:var(--mute)}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.handoff{background:var(--card);border:2px solid var(--brand);border-radius:12px;padding:14px;margin-bottom:10px}
.handoff blockquote{margin:8px 0 0;padding:6px 10px;border-left:3px solid var(--line);color:var(--mute);white-space:pre-wrap;word-break:break-word}
.empty{text-align:center;color:var(--mute);padding:40px 0}
.err{color:var(--bad);min-height:20px;margin-top:8px}
.modal{position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px;z-index:10}
.modal .box{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px;width:100%;max-width:460px}
.modal textarea{min-height:110px;resize:vertical}
.hint{font-size:13px;margin:8px 0;padding:8px 10px;border-radius:8px;border:1px solid var(--line)}
.hidden{display:none}
</style>
</head>
<body>
<header>
  <h1 id="title">Orders</h1>
  <button id="refresh" class="hidden">Refresh</button>
  <button id="logout" class="hidden">Log out</button>
</header>

<div id="loginView" class="login">
  <h2>Owner login</h2>
  <p>Enter your admin key to view orders.</p>
  <input id="key" type="password" placeholder="Admin key" autocomplete="current-password">
  <div class="err" id="loginErr"></div>
  <button class="primary" id="loginBtn" style="width:100%;margin-top:6px">Open dashboard</button>
</div>

<main id="appView" class="hidden">
  <div id="handoffs"></div>
  <div class="stats" id="stats"></div>
  <div class="bar" id="tabs"></div>
  <div class="bar"><input id="search" placeholder="Search by order ID, name or phone"></div>
  <div id="list"></div>
</main>

<div class="modal hidden" id="modal">
  <div class="box">
    <h3 style="margin:0 0 4px" id="mTitle">Message customer</h3>
    <div class="mute" id="mSub"></div>
    <div class="hint" id="mMode"></div>
    <textarea id="mText" maxlength="900" placeholder="Type your message"></textarea>
    <div class="err" id="mErr"></div>
    <div class="actions" style="justify-content:flex-end">
      <button id="mCancel">Close</button>
      <button class="primary" id="mSend">Send</button>
    </div>
  </div>
</div>

<script>
(function(){
  var KEY_NAME = 'adminKey';
  var orders = [], handoffs = [], filter = 'all', business = 'Sweet Crumbs', timer = null, target = null;
  var $ = function(id){ return document.getElementById(id); };

  function getKey(){ try { return sessionStorage.getItem(KEY_NAME) || ''; } catch(e){ return window.__k || ''; } }
  function setKey(k){ try { sessionStorage.setItem(KEY_NAME, k); } catch(e){ window.__k = k; } }
  function clearKey(){ try { sessionStorage.removeItem(KEY_NAME); } catch(e){} window.__k = ''; }

  function api(path, opts){
    opts = opts || {};
    opts.headers = Object.assign({'x-admin-api-key': getKey(), 'Content-Type': 'application/json'}, opts.headers || {});
    return fetch('/admin' + path, opts).then(function(r){
      if (r.status === 401) { logout(); throw new Error('Wrong admin key'); }
      return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || ('Error ' + r.status)); return j; });
    });
  }

  function el(tag, cls, text){
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;   // textContent keeps customer text from running as HTML
    return e;
  }
  function rs(n){ return '\\u20b9' + Number(n || 0).toLocaleString('en-IN'); }
  function badge(text, kind){ return el('span', 'badge b-' + kind, text); }
  function payKind(s){ return s === 'Paid' ? 'ok' : 'warn'; }
  function ordKind(s){ return s === 'Cancelled' ? 'bad' : s === 'Completed' ? 'ok' : s === 'Confirmed' ? 'info' : 'warn'; }
  function delKind(s){ return s === 'Cancelled' ? 'bad' : (s === 'Delivered' || s === 'Picked Up') ? 'ok' : s === 'Dispatched' ? 'info' : 'mute'; }
  function isActive(o){ return o.order_status !== 'Completed' && o.order_status !== 'Cancelled'; }
  function sameDay(iso){ var d = new Date(iso); return !isNaN(d) && d.toDateString() === new Date().toDateString(); }

  var FILTERS = [
    ['all','All'], ['unpaid','Awaiting payment'], ['active','Active'], ['done','Completed'], ['cancelled','Cancelled']
  ];
  function matches(o){
    if (filter === 'unpaid') return o.payment_status !== 'Paid' && o.order_status !== 'Cancelled';
    if (filter === 'active') return isActive(o);
    if (filter === 'done') return o.order_status === 'Completed';
    if (filter === 'cancelled') return o.order_status === 'Cancelled';
    return true;
  }

  function renderStats(){
    var today = orders.filter(function(o){ return sameDay(o.created_at); }).length;
    var unpaid = orders.filter(function(o){ return o.payment_status !== 'Paid' && o.order_status !== 'Cancelled'; }).length;
    var active = orders.filter(isActive).length;
    var revenue = orders.filter(function(o){ return o.payment_status === 'Paid' && o.order_status !== 'Cancelled'; })
      .reduce(function(s,o){ return s + Number(o.total || 0); }, 0);
    var box = $('stats'); box.textContent = '';
    [[today,'Orders today'],[unpaid,'Awaiting payment'],[active,'Active orders'],[rs(revenue),'Paid revenue']].forEach(function(x){
      var d = el('div','stat'); d.appendChild(el('b','',String(x[0]))); d.appendChild(el('span','',x[1])); box.appendChild(d);
    });
  }
  function renderTabs(){
    var box = $('tabs'); box.textContent = '';
    FILTERS.forEach(function(f){
      var b = el('button', 'tab' + (filter === f[0] ? ' active' : ''), f[1]);
      b.onclick = function(){ filter = f[0]; render(); };
      box.appendChild(b);
    });
  }
  function actionBtn(label, action, order, cls, confirmText){
    var b = el('button', cls || '', label);
    b.onclick = function(){
      if (confirmText && !confirm(confirmText)) return;
      b.disabled = true;
      api('/orders/' + encodeURIComponent(order.order_id) + '/action', { method:'POST', body: JSON.stringify({ action: action }) })
        .then(load).catch(function(e){ alert(e.message); b.disabled = false; });
    };
    return b;
  }
  function renderList(){
    var q = $('search').value.trim().toLowerCase();
    var list = orders.filter(matches).filter(function(o){
      return !q || [o.order_id, o.name, o.mobile, o.phone].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    var box = $('list'); box.textContent = '';
    if (!list.length) { box.appendChild(el('div','empty','No orders here yet.')); return; }
    list.forEach(function(o){
      var c = el('div','order');
      var top = el('div','row');
      var left = el('div'); left.appendChild(el('span','oid',o.order_id || ('#' + o.n)));
      left.appendChild(el('span','mute','  \\u00b7  ' + new Date(o.created_at).toLocaleString()));
      top.appendChild(left);
      var bs = el('div'); bs.style.display = 'flex'; bs.style.gap = '6px'; bs.style.flexWrap = 'wrap';
      bs.appendChild(badge('Payment: ' + o.payment_status, payKind(o.payment_status)));
      bs.appendChild(badge(o.order_status, ordKind(o.order_status)));
      bs.appendChild(badge(o.delivery_status, delKind(o.delivery_status)));
      top.appendChild(bs); c.appendChild(top);

      var g = el('div','grid');
      [['Customer', o.name + ' (' + o.mobile + ')'],
       ['Cake', o.flavour + ', ' + o.size + ' x ' + o.qty],
       ['Total', rs(o.total)],
       ['Needed on', o.required_at],
       ['Receive', o.receive + (o.address ? ' - ' + o.address : '')],
       ['Cake message', o.message || '-']].forEach(function(p){
        var d = el('div'); d.appendChild(el('div','mute',p[0])); d.appendChild(el('div','',p[1])); g.appendChild(d);
      });
      c.appendChild(g);

      var a = el('div','actions');
      if (o.order_status !== 'Cancelled' && o.order_status !== 'Completed') {
        if (o.payment_status !== 'Paid') a.appendChild(actionBtn('Mark paid','paid',o,'primary'));
        if (o.order_status === 'Confirmed') a.appendChild(actionBtn('Preparing','preparing',o));
        if (o.order_status === 'Confirmed' || o.order_status === 'Preparing') a.appendChild(actionBtn('Ready','ready',o));
        if (o.receive === 'Delivery' && o.delivery_status === 'Not Dispatched') a.appendChild(actionBtn('Dispatched','dispatched',o));
        a.appendChild(actionBtn('Completed','completed',o));
        a.appendChild(actionBtn('Cancel order','cancelled',o,'danger','Cancel order ' + o.order_id + '?'));
      }
      var m = el('button','', 'Message customer');
      m.onclick = function(){ openModal(o); };
      a.appendChild(m);
      if (o.payment_link && o.payment_status !== 'Paid') {
        var cp = el('button','','Copy pay link');
        cp.onclick = function(){ navigator.clipboard && navigator.clipboard.writeText(o.payment_link); cp.textContent = 'Copied'; };
        a.appendChild(cp);
      }
      c.appendChild(a); box.appendChild(c);
    });
  }
  function renderHandoffs(){
    var box = $('handoffs'); box.textContent = '';
    handoffs.forEach(function(h){
      var c = el('div','handoff');
      var top = el('div','row');
      top.appendChild(el('span','oid','Needs your reply: ' + (h.name || ('+' + h.phone))));
      top.appendChild(el('span','mute', new Date(h.requestedAt).toLocaleString()));
      c.appendChild(top);
      c.appendChild(el('div','mute','+' + h.phone + (h.reason ? '  \u00b7  ' + h.reason : '')));
      (h.messages || []).forEach(function(m){ c.appendChild(el('blockquote','',m)); });
      var a = el('div','actions');
      var r = el('button','primary','Reply');
      r.onclick = function(){ openModal({ name: h.name || 'Customer', phone: h.phone, order_id: h.reason || 'Handoff' }); };
      a.appendChild(r);
      var d = el('button','','Resolve (turn bot back on)');
      d.onclick = function(){
        d.disabled = true;
        api('/handoffs/' + encodeURIComponent(h.phone) + '/resolve', { method:'POST', body:'{}' })
          .then(load).catch(function(e){ alert(e.message); d.disabled = false; });
      };
      a.appendChild(d);
      c.appendChild(a); box.appendChild(c);
    });
  }
  function render(){ renderHandoffs(); renderStats(); renderTabs(); renderList(); }

  function load(){
    return Promise.all([api('/orders'), api('/handoffs')]).then(function(r){
      orders = r[0].orders || []; business = r[0].businessName || business; handoffs = r[1].handoffs || [];
      $('title').textContent = business + ' \\u00b7 Orders' + (handoffs.length ? ' (' + handoffs.length + ' need reply)' : '');
      render();
    }).catch(function(e){ if (e.message !== 'Wrong admin key') { $('list').textContent = ''; $('list').appendChild(el('div','empty',e.message)); } });
  }

  function show(loggedIn){
    $('loginView').classList.toggle('hidden', loggedIn);
    $('appView').classList.toggle('hidden', !loggedIn);
    $('refresh').classList.toggle('hidden', !loggedIn);
    $('logout').classList.toggle('hidden', !loggedIn);
  }
  function logout(){ clearKey(); clearInterval(timer); show(false); $('loginErr').textContent = 'Please enter the admin key.'; }
  function login(){
    var k = $('key').value.trim();
    if (!k) return;
    setKey(k); $('loginErr').textContent = '';
    api('/orders').then(function(){
      $('key').value = ''; show(true);
      clearInterval(timer); timer = setInterval(load, 30000);
      return load();
    }).catch(function(e){ clearKey(); $('loginErr').textContent = e.message; });
  }

  // ----- message modal -----
  function openModal(o){
    target = o; $('mErr').textContent = ''; $('mText').value = ''; $('mSend').disabled = false;
    $('mSub').textContent = o.name + ' \\u00b7 ' + o.phone + ' \\u00b7 ' + o.order_id;
    $('mMode').textContent = 'Checking WhatsApp window...';
    $('modal').classList.remove('hidden');
    api('/contact/' + encodeURIComponent(o.phone)).then(function(s){
      if (s.optedOut) { $('mMode').textContent = 'This customer replied STOP. You cannot message them.'; $('mSend').disabled = true; }
      else if (s.windowOpen) $('mMode').textContent = 'Free reply: the customer wrote in the last 24 hours, so your text is sent as a normal message.';
      else $('mMode').textContent = 'Template message: the 24-hour window is closed, so your text is sent inside the approved "business_first_contact" template. This is a marketing template and is charged by WhatsApp.';
    }).catch(function(e){ $('mMode').textContent = e.message; });
  }
  function send(){
    var text = $('mText').value.trim();
    if (!text) { $('mErr').textContent = 'Type a message first.'; return; }
    $('mSend').disabled = true; $('mErr').textContent = '';
    api('/messages/customer', { method:'POST', body: JSON.stringify({ to: target.phone, text: text }) })
      .then(function(r){ $('modal').classList.add('hidden'); alert(r.mode === 'free' ? 'Message sent.' : 'Template message sent.'); })
      .catch(function(e){ $('mErr').textContent = e.message; $('mSend').disabled = false; });
  }

  $('loginBtn').onclick = login;
  $('key').onkeydown = function(e){ if (e.key === 'Enter') login(); };
  $('refresh').onclick = load;
  $('logout').onclick = logout;
  $('search').oninput = renderList;
  $('mCancel').onclick = function(){ $('modal').classList.add('hidden'); };
  $('mSend').onclick = send;

  if (getKey()) {
    api('/orders').then(function(){
      show(true); timer = setInterval(load, 30000); return load();
    }).catch(function(){ show(false); });
  }
})();
</script>
</body>
</html>`;