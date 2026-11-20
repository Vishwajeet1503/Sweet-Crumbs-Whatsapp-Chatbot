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
.support{display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:12px;margin-bottom:16px;height:480px}
.pane{background:var(--card);border:1px solid var(--line);border-radius:12px;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.pane h3{margin:0;padding:12px 14px;border-bottom:1px solid var(--line);font-size:15px}
.scroll{overflow-y:auto;flex:1;min-height:0}
.conv{padding:10px 14px;border-bottom:1px solid var(--line);cursor:pointer}
.conv:hover,.conv.sel{background:var(--bg)}
.conv .top{display:flex;justify-content:space-between;gap:8px;align-items:center}
.conv .nm{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.conv .last{color:var(--mute);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.dot{background:var(--brand);color:var(--brand-ink);border-radius:99px;font-size:11px;font-weight:700;padding:1px 7px}
.chathead{padding:10px 14px;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.thread{flex:1;min-height:0;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;background:var(--bg)}
.msg{max-width:78%;padding:8px 11px;border-radius:12px;border:1px solid var(--line);background:var(--card);white-space:pre-wrap;word-break:break-word}
.msg.admin{align-self:flex-end;background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.msg.bot{align-self:flex-start;border-style:dashed;color:var(--mute)}
.msg small{display:block;margin-top:3px;font-size:11px;opacity:.75}
.msg.failed{border-color:var(--bad)}
.composer{padding:10px 14px;border-top:1px solid var(--line)}
.composer textarea{min-height:56px;resize:none}
.composer .actions{margin-top:6px;justify-content:space-between;align-items:center}
@media (max-width:700px){.support{grid-template-columns:1fr;height:auto}.pane{max-height:420px}}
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
  <section class="support">
    <div class="pane">
      <h3>Support inbox <span id="inboxBadge" class="dot hidden"></span></h3>
      <div class="scroll" id="inboxList"></div>
    </div>
    <div class="pane" id="chatPane">
      <div class="empty" id="chatEmpty">Select a customer to open the chat.</div>
      <div class="hidden" id="chatBox" style="display:none;flex-direction:column;flex:1;min-height:0">
        <div class="chathead">
          <div><b id="chName"></b> <span class="mute" id="chPhone"></span> <span id="chStatus"></span></div>
          <button id="chToggle"></button>
        </div>
        <div class="thread" id="thread"></div>
        <div class="composer">
          <div class="mute" id="chMode"></div>
          <textarea id="chText" maxlength="900" placeholder="Type a reply"></textarea>
          <div class="actions"><span class="err" id="chErr"></span><button class="primary" id="chSend">Send</button></div>
        </div>
      </div>
    </div>
  </section>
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
  var orders = [], inbox = [], current = null, filter = 'all', business = 'Sweet Crumbs', timer = null, target = null;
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
  function render(){ renderStats(); renderTabs(); renderList(); }

  function load(){
    return Promise.all([api('/orders'), loadInbox()]).then(function(r){
      orders = r[0].orders || []; business = r[0].businessName || business;
      render();
    }).catch(function(e){ if (e.message !== 'Wrong admin key') { $('list').textContent = ''; $('list').appendChild(el('div','empty',e.message)); } });
  }


  // ----- support inbox + chat -----
  function ago(t){
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'now'; if (m < 60) return m + ' min'; if (m < 1440) return Math.round(m / 60) + ' h';
    return new Date(t).toLocaleDateString();
  }
  function stKind(st){ return st === 'pending' ? 'warn' : st === 'active' ? 'info' : 'mute'; }
  function stName(st){ return st === 'pending' ? 'Pending' : st === 'active' ? 'Active' : 'Resolved'; }
  function loadInbox(){
    return api('/inbox').then(function(r){
      inbox = r.conversations || [];
      var pend = inbox.filter(function(c){ return c.status === 'pending'; }).length;
      $('title').textContent = business + ' \\u00b7 Orders' + (pend ? ' (' + pend + ' need reply)' : '');
      renderInbox();
      if (current) refreshChatHead();
      return r;
    });
  }
  function renderInbox(){
    var box = $('inboxList'); box.textContent = '';
    var unread = inbox.reduce(function(n, c){ return n + c.unread; }, 0);
    $('inboxBadge').textContent = unread; $('inboxBadge').classList.toggle('hidden', !unread);
    if (!inbox.length) { box.appendChild(el('div','empty','No one needs help right now.')); return; }
    inbox.forEach(function(c){
      var d = el('div', 'conv' + (c.phone === current ? ' sel' : ''));
      var top = el('div','top');
      top.appendChild(el('span','nm', c.name || ('+' + c.phone)));
      top.appendChild(badge(stName(c.status), stKind(c.status)));
      d.appendChild(top);
      var row = el('div','top');
      row.appendChild(el('span','mute', '+' + c.phone));
      row.appendChild(el('span','mute', ago(c.lastMessage ? c.lastMessage.createdAt : c.requestedAt)));
      d.appendChild(row);
      var l = el('div','last');
      l.textContent = c.lastMessage ? ((c.lastMessage.direction === 'in' ? '' : 'You: ') + c.lastMessage.text) : (c.reason || '');
      d.appendChild(l);
      if (c.unread) d.appendChild(el('span','dot', c.unread + ' new'));
      d.onclick = function(){ openChat(c.phone); };
      box.appendChild(d);
    });
  }
  function conv(){ return inbox.filter(function(c){ return c.phone === current; })[0]; }
  function refreshChatHead(){
    var c = conv(); if (!c) return;
    $('chName').textContent = c.name || 'Customer';
    $('chPhone').textContent = '+' + c.phone;
    var st = $('chStatus'); st.textContent = ''; st.appendChild(badge(stName(c.status), stKind(c.status)));
    $('chToggle').textContent = c.status === 'resolved' ? 'Reopen (bot stays off)' : 'Resolve (turn bot back on)';
  }
  function openChat(phone){
    current = phone;
    $('chatEmpty').style.display = 'none';
    $('chatBox').style.display = 'flex';
    $('chErr').textContent = ''; $('chText').value = '';
    $('chMode').textContent = 'Checking WhatsApp window...';
    refreshChatHead(); renderInbox();
    api('/contact/' + encodeURIComponent(phone)).then(function(s){
      if (current !== phone) return;
      $('chSend').disabled = !!s.optedOut;
      $('chMode').textContent = s.optedOut ? 'This customer replied STOP. You cannot message them.'
        : s.windowOpen ? 'Free reply: sent as a normal WhatsApp message.'
        : 'Window closed: your text goes in the paid "business_first_contact" template.';
    }).catch(function(e){ $('chMode').textContent = e.message; });
    loadThread(true);
  }
  function loadThread(markRead){
    var phone = current; if (!phone) return Promise.resolve();
    return api('/conversations/' + encodeURIComponent(phone) + '/messages?limit=100').then(function(r){
      if (phone !== current) return;
      var th = $('thread');
      var atBottom = th.scrollHeight - th.scrollTop - th.clientHeight < 60;
      th.textContent = '';
      (r.messages || []).forEach(function(m){
        var who = m.direction === 'in' ? 'cust' : (m.sender === 'admin' ? 'admin' : 'bot');
        var b = el('div', 'msg ' + who + (m.status === 'failed' ? ' failed' : ''));
        b.appendChild(document.createTextNode(m.text || ''));
        var meta = new Date(m.createdAt).toLocaleString([], { hour:'2-digit', minute:'2-digit', day:'numeric', month:'short' });
        if (who === 'admin') meta = 'You \\u00b7 ' + meta + ' \\u00b7 ' + (m.status || 'sent');
        else if (who === 'bot') meta = 'Bot \\u00b7 ' + meta;
        b.appendChild(el('small','', meta));
        th.appendChild(b);
      });
      if (markRead || atBottom) th.scrollTop = th.scrollHeight;
      var c = conv();
      if (c && c.unread) return api('/conversations/' + encodeURIComponent(phone) + '/read', { method:'POST', body:'{}' }).then(loadInbox);
    }).catch(function(e){ $('chErr').textContent = e.message; });
  }
  function sendChat(){
    var text = $('chText').value.trim();
    if (!text || !current) return;
    var phone = current, btn = $('chSend');
    btn.disabled = true; btn.textContent = 'Sending...'; $('chErr').textContent = '';
    api('/messages/customer', { method:'POST', body: JSON.stringify({ to: phone, text: text }) })
      .then(function(){ $('chText').value = ''; return loadThread(true).then(loadInbox); })
      .catch(function(e){ $('chErr').textContent = 'Not sent: ' + e.message; loadThread(false); })
      .then(function(){ btn.disabled = false; btn.textContent = 'Send'; });
  }
  function toggleChat(){
    var c = conv(); if (!c) return;
    var b = $('chToggle'); b.disabled = true;
    var path = c.status === 'resolved' ? '/handoffs/' + encodeURIComponent(c.phone) + '/reopen' : '/handoffs/' + encodeURIComponent(c.phone) + '/resolve';
    api(path, { method:'POST', body:'{}' }).then(loadInbox)
      .catch(function(e){ $('chErr').textContent = e.message; })
      .then(function(){ b.disabled = false; });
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

  setInterval(function(){
    if (document.hidden || !getKey() || $('appView').classList.contains('hidden')) return;
    loadInbox().then(function(){ return loadThread(false); }).catch(function(){});
  }, 10000);

  $('loginBtn').onclick = login;
  $('key').onkeydown = function(e){ if (e.key === 'Enter') login(); };
  $('refresh').onclick = load;
  $('logout').onclick = logout;
  $('search').oninput = renderList;
  $('mCancel').onclick = function(){ $('modal').classList.add('hidden'); };
  $('mSend').onclick = send;
  $('chSend').onclick = sendChat;
  $('chToggle').onclick = toggleChat;
  $('chText').onkeydown = function(e){ if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendChat(); };

  if (getKey()) {
    api('/orders').then(function(){
      show(true); timer = setInterval(load, 30000); return load();
    }).catch(function(){ show(false); });
  }
})();
</script>
</body>
</html>`;
