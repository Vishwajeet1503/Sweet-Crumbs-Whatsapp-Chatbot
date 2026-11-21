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
:root{color-scheme:light;--bg:#F3E2C5;--card:#FBF4E6;--ink:#321911;--mute:#5C4A3C;--line:#DCC4A0;--brand:#AF5E23;--brand-ink:#FFF6E6;--ok:#4A5D23;--warn:#8A4B00;--bad:#B3261E;--info:#823613;--hdr:#EFD3A9;--hdr-ink:#321911;--title:#823613;--sel-bg:#321911;--sel-ink:#F3E2C5;--ring:#C19F80;--shadow:0 1px 3px rgba(50,25,17,.16);--c1:#AF5E23;--c2:#A56545;--c3:#C19F80;--c4:#766A5C}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{display:flex;align-items:center;gap:12px;padding:14px 20px;background:var(--hdr);color:var(--hdr-ink);position:sticky;top:0;z-index:5;border-bottom:4px solid #AF5E23;box-shadow:0 2px 8px rgba(50,25,17,.2)}
header h1{font-size:18px;margin:0;flex:1;font-weight:700;letter-spacing:.2px}
header button{background:rgba(255,255,255,.45);color:var(--hdr-ink);border-color:rgba(43,26,18,.35)}
header button:hover{background:#FBF4E6;border-color:var(--hdr-ink)}
button{font:inherit;cursor:pointer;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:7px 12px}
button:hover{border-color:var(--brand)}
button.primary{background:var(--brand);color:var(--brand-ink);border-color:var(--brand);font-weight:600}
button.primary:hover{filter:brightness(1.08)}
input:focus,textarea:focus{outline:2px solid var(--ring);outline-offset:0;border-color:var(--brand)}
button.danger{color:var(--bad)}
button:disabled{opacity:.5;cursor:default}
main{max-width:1100px;margin:0 auto;padding:16px}
.login{max-width:380px;margin:12vh auto;background:var(--card);border:1px solid var(--line);border-top:5px solid var(--brand);border-radius:14px;padding:24px;box-shadow:0 8px 30px rgba(43,26,18,.2)}
.login h2{margin:0 0 6px;color:var(--title)}
.login p{color:var(--mute);margin:0 0 14px}
input,textarea{width:100%;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:9px 11px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.stat{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--c1);border-radius:12px;padding:12px 14px;box-shadow:var(--shadow)}
.stat:nth-child(2){border-top-color:var(--c2)}.stat:nth-child(3){border-top-color:var(--c3)}.stat:nth-child(4){border-top-color:var(--c4)}
.stat b{display:block;font-size:24px;color:var(--title)}
.stat span{color:var(--mute);font-size:13px}
.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.bar input{flex:1;min-width:180px}
.tab.active{background:var(--sel-bg);color:var(--sel-ink);border-color:var(--sel-line);font-weight:700}
.order{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:12px;box-shadow:var(--shadow)}
.row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between}
.oid{font-weight:700;font-size:16px;color:var(--title)}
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
.fab{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:50%;background:var(--brand);color:var(--brand-ink);border:none;box-shadow:0 4px 14px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:0;z-index:20}
.fab svg{width:26px;height:26px}
.fab .dot{position:absolute;top:-4px;right:-4px;background:#B3261E;color:#fff;border:2px solid var(--bg);min-width:22px;text-align:center;font-size:12px;padding:1px 5px}
.panel{position:fixed;border-top:4px solid var(--brand);right:20px;bottom:88px;width:370px;height:540px;max-height:calc(100vh - 110px);background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.4);display:flex;flex-direction:column;overflow:hidden;z-index:20}
.pcol{display:flex;flex-direction:column;flex:1;min-height:0}
.phead b{color:var(--title)}
.phead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line)}
.ptabs{display:flex;border-bottom:1px solid var(--line)}
.ptabs button{flex:1;border:none;border-radius:0;border-bottom:2px solid transparent;background:none}
.ptabs button.on{border-bottom-color:var(--brand);font-weight:700;color:var(--title)}
.scroll{overflow-y:auto;flex:1;min-height:0}
.chips{display:flex;gap:6px;padding:8px 14px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.chips button{padding:3px 10px;font-size:13px;border-radius:99px}
.chips button.on{background:var(--sel-bg);color:var(--sel-ink);border-color:var(--sel-line);font-weight:700}
.pfoot{padding:8px 14px;border-top:1px solid var(--line);text-align:right}
.nt{padding:10px 14px;border-bottom:1px solid var(--line);cursor:pointer}
.nt.unread{background:var(--bg);border-left:3px solid var(--brand)}
@media (max-width:700px){.panel{right:0;left:0;bottom:0;top:0;width:auto;height:auto;max-height:none;border-radius:0}.fab{right:14px;bottom:14px}}
.conv{padding:10px 14px;border-bottom:1px solid var(--line);cursor:pointer}
.conv:hover,.conv.sel{background:var(--bg)}
.conv .top{display:flex;justify-content:space-between;gap:8px;align-items:center}
.conv .nm{color:var(--title);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.conv .last{color:var(--mute);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.dot{background:var(--brand);color:var(--brand-ink);border-radius:99px;font-size:11px;font-weight:700;padding:1px 7px;display:inline-block}
.chathead{flex-wrap:nowrap!important;padding:10px 14px;gap:8px;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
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
.hidden{display:none!important}
</style>
</head>
<body>
<header>
  <h1 id="title">Orders</h1>
  <button id="sound" class="hidden" title="Beep when something new arrives">Sound: On</button>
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
  <div class="stats" id="stats"></div>
  <div class="bar" id="tabs"></div>
  <div class="bar"><input id="search" placeholder="Search by order ID, name or phone"></div>
  <div id="list"></div>
</main>

<button id="fab" class="fab hidden" aria-label="Messages and notifications">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.6-.8L3 21l1.9-5.3A8.4 8.4 0 1 1 21 11.5z"/></svg>
  <span id="fabBadge" class="dot hidden"></span>
</button>
<div id="panel" class="panel hidden">
  <div id="listView" class="pcol">
    <div class="phead"><b>Messages</b><span><button class="primary" id="pNew">New chat</button> <button id="pClose">Close</button></span></div>
    <div class="ptabs">
      <button id="tabChats" class="on">Chats <span id="chatDot" class="dot hidden"></span></button>
      <button id="tabOrders">Alerts <span id="ordDot" class="dot hidden"></span></button>
    </div>
    <div class="chips" id="chips"></div>
    <div class="scroll" id="inboxList"></div>
    <div class="scroll hidden" id="notifList"></div>
    <div class="pfoot hidden" id="notifFoot"><button id="markAll">Mark all as read</button></div>
  </div>
  <div id="newView" class="pcol hidden">
    <div class="chathead"><button id="nvBack">&larr; Back</button><b>Start a new chat</b></div>
    <div class="scroll" style="padding:12px 14px">
      <label class="mute" for="nvPhone">Customer phone number</label>
      <input id="nvPhone" type="tel" inputmode="tel" autocomplete="off" placeholder="9876543210 or 919876543210">
      <div id="nvMatches"></div>
      <label class="mute" for="nvBiz" style="display:block;margin-top:10px">Business name</label>
      <input id="nvBiz" maxlength="60">
      <label class="mute" for="nvText" style="display:block;margin-top:10px">Your message (goes in the blank line of the template)</label>
      <textarea id="nvText" maxlength="600" placeholder="We have fresh cakes and special offers available today!"></textarea>
      <div class="mute" style="margin-top:10px">Preview of what the customer receives:</div>
      <div class="msg" id="nvPreview" style="max-width:100%;margin-top:4px;font-size:13px"></div>
      <div class="mute" style="margin-top:6px">This is your approved template, so the greeting, buttons and STOP line are added for you. WhatsApp may charge for it.</div>
      <div class="err" id="nvErr" style="margin-top:6px"></div>
      <div style="margin-top:8px;text-align:right"><button class="primary" id="nvSend">Send</button></div>
    </div>
  </div>
  <div id="chatBox" class="pcol hidden">
    <div class="chathead">
      <button id="chBack">&larr; Back</button>
      <div style="flex:1;min-width:0;line-height:1.3"><div><b id="chName"></b></div><div class="mute" style="font-size:12px"><span id="chPhone"></span> <span id="chStatus"></span></div></div>
      <button id="chToggle"></button>
      <span style="position:relative">
        <button id="chMenuBtn" aria-label="More options" title="More options">&#8942;</button>
        <div id="chMenu" class="hidden" style="position:absolute;right:0;top:100%;margin-top:4px;background:var(--card);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.25);z-index:30;min-width:150px;overflow:hidden">
          <button id="chClear" style="display:block;width:100%;border:none;border-radius:0;text-align:left">Clear chat</button>
          <button id="chDelete" class="err" style="display:block;width:100%;border:none;border-radius:0;text-align:left">Delete chat</button>
        </div>
      </span>
    </div>
    <div class="thread" id="thread"></div>
    <div class="composer">
      <div class="mute" id="chMode"></div>
      <textarea id="chText" maxlength="900" placeholder="Type a reply"></textarea>
      <div class="actions"><span class="err" id="chErr"></span><button class="primary" id="chSend">Send</button></div>
    </div>
  </div>
</div>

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
  var orders = [], inbox = [], notifs = [], notifUnread = 0, tab = 'chats', stFilter = 'all', current = null, filter = 'all', business = 'Sweet Crumbs', timer = null, target = null;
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
        .then(function(r){
          var n = r.customerNotified;
          if (n === 'window_closed') alert('Order updated. The customer was NOT messaged because the 24-hour WhatsApp window is closed. Use "Message customer" if you want to tell them.');
          else if (n === 'failed') alert('Order updated, but the WhatsApp message to the customer failed. Use "Message customer" to tell them.');
          else if (n === 'opted_out') alert('Order updated. This customer replied STOP, so no message was sent.');
          return load();
        }).catch(function(e){ alert(e.message); b.disabled = false; });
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
    return Promise.all([api('/orders'), loadInbox(), loadNotifs()]).then(function(r){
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
  function stName(st){ return st === 'pending' ? 'Pending' : st === 'active' ? 'Active' : st === 'new' ? 'New' : 'Resolved'; }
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
    updateFab(); renderChips();
    var shown = inbox.filter(function(c){ return stFilter === 'all' || c.status === stFilter; });
    if (!shown.length) { box.appendChild(el('div','empty', inbox.length ? 'No ' + stName(stFilter).toLowerCase() + ' chats.' : 'No one needs help right now.')); return; }
    shown.forEach(function(c){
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
  function renderChips(){
    var box = $('chips'); box.textContent = '';
    [['all','All'],['pending','Pending'],['active','Active'],['resolved','Resolved']].forEach(function(f){
      var n = f[0] === 'all' ? inbox.length : inbox.filter(function(c){ return c.status === f[0]; }).length;
      var b = el('button', stFilter === f[0] ? 'on' : '', f[1] + ' ' + n);
      b.onclick = function(){ stFilter = f[0]; renderInbox(); };
      box.appendChild(b);
    });
  }
  function conv(){
    return inbox.filter(function(c){ return c.phone === current; })[0] || (current ? { phone: current, name: '', status: 'new', kind: 'owner', unread: 0 } : undefined);
  }
  function refreshChatHead(){
    var c = conv(); if (!c) return;
    $('chName').textContent = c.name || 'Customer';
    $('chPhone').textContent = '+' + c.phone;
    var st = $('chStatus'); st.textContent = ''; st.appendChild(badge(stName(c.status), stKind(c.status)));
    $('chToggle').classList.toggle('hidden', c.kind === 'owner' || c.status === 'new'); // nothing to resolve in a chat you started
    $('chToggle').textContent = c.status === 'resolved' ? 'Reopen' : 'Resolve';
    $('chToggle').title = c.status === 'resolved' ? 'Reopen this chat: the bot stays quiet' : 'Close this chat and turn the bot back on';
  }
  function openChat(phone){
    current = phone;
    showView('chatBox');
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
        var who = m.direction === 'in' ? 'cust' : (m.sender === 'admin' || m.sender === 'broadcast' ? 'admin' : 'bot');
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


  // ----- floating chat icon, badge, notifications -----
  var lastTotal = null, soundOn = true, actx = null;
  try { soundOn = localStorage.getItem('sound') !== 'off'; } catch(e){}
  function beep(){
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + 0.18);
    } catch(e){}
  }
  function chatUnread(){ return inbox.reduce(function(n, c){ return n + c.unread; }, 0); }
  function setDot(id, n){ var d = $(id); d.textContent = n > 99 ? '99+' : String(n); d.classList.toggle('hidden', !n); }
  function updateFab(){
    var c = chatUnread(), total = c + notifUnread;
    if (lastTotal !== null && total > lastTotal && soundOn) beep();
    lastTotal = total;
    setDot('fabBadge', total); setDot('chatDot', c); setDot('ordDot', notifUnread);
    document.title = (total ? '(' + total + ') ' : '') + 'Orders Dashboard';
  }
  function loadNotifs(){
    return api('/notifications?limit=30').then(function(r){
      notifs = r.notifications || []; notifUnread = r.unread || 0; renderNotifs(); updateFab();
    });
  }
  function renderNotifs(){
    var box = $('notifList'); box.textContent = '';
    if (!notifs.length) { box.appendChild(el('div','empty','No alerts yet.')); return; }
    notifs.forEach(function(n){
      var d = el('div', 'nt' + (n.read ? '' : ' unread'));
      d.appendChild(el('div','', n.title));
      d.appendChild(el('div','mute', n.body));
      d.appendChild(el('div','mute', new Date(n.createdAt).toLocaleString()));
      d.onclick = function(){
        var om = String(n.title || '').match(/O-\\d+/); $('search').value = om ? om[0] : n.refId; filter = 'all'; render(); closePanel();
        $('list').scrollIntoView({ behavior:'smooth' });
        if (!n.read) api('/notifications/read', { method:'POST', body: JSON.stringify({ ids: [n.id] }) }).then(loadNotifs).catch(function(){});
      };
      box.appendChild(d);
    });
  }
  function setTab(t){
    tab = t;
    $('tabChats').classList.toggle('on', t === 'chats'); $('tabOrders').classList.toggle('on', t === 'orders');
    $('inboxList').classList.toggle('hidden', t !== 'chats');
    $('chips').classList.toggle('hidden', t !== 'chats');
    $('notifList').classList.toggle('hidden', t !== 'orders');
    $('notifFoot').classList.toggle('hidden', t !== 'orders');
  }
  function openPanel(){
    $('panel').classList.remove('hidden');
    if (!current) showView('listView');
    loadInbox().catch(function(){}); loadNotifs().catch(function(){});
  }
  function closePanel(){ $('panel').classList.add('hidden'); }
  function backToList(){
    current = null; showView('listView'); renderInbox();
  }


  // ----- start a new chat with any number -----
  var customers = null;
  function normPhone(v){
    var p = String(v || '').replace(/[^0-9]/g, '');
    if (/^[6-9][0-9]{9}$/.test(p)) p = '91' + p;
    return /^[0-9]{8,15}$/.test(p) ? p : '';
  }
  function showView(id){
    ['listView', 'newView', 'chatBox'].forEach(function(v){ $(v).classList.toggle('hidden', v !== id); });
  }
  function openNew(){
    current = null; $('nvErr').textContent = ''; $('nvPhone').value = ''; $('nvText').value = ''; $('nvMatches').textContent = ''; $('nvBiz').value = business; renderPreview();
    showView('newView'); $('nvPhone').focus();
    if (!customers) api('/customers').then(function(r){ customers = r.customers || []; }).catch(function(){ customers = []; });
  }
  function renderPreview(){
    var biz = $('nvBiz').value.trim() || business, msg = $('nvText').value.trim() || '(your message)';
    $('nvPreview').textContent = 'Hello! \\ud83d\\udc4b\\n\\nThis is ' + biz + '.\\n\\n' + msg +
      '\\n\\nTap one of the options below to get started. Our team will be happy to assist you!\\n\\nThank you for your time! \\u2764\\ufe0f\\n\\nIf you don\\'t wish to receive further updates, reply STOP.\\n[ Order Now ]  [ Other Services ]';
  }
  function renderMatches(){
    var box = $('nvMatches'); box.textContent = '';
    var q = $('nvPhone').value.trim().toLowerCase();
    if (!q || !customers) return;
    var digits = q.replace(/[^0-9]/g, '');
    customers.filter(function(c){
      return (c.name || '').toLowerCase().indexOf(q) >= 0 || (digits && (String(c.phone).indexOf(digits) >= 0 || String(c.mobile || '').indexOf(digits) >= 0));
    }).slice(0, 5).forEach(function(c){
      var b = el('div', 'conv');
      b.appendChild(el('div', 'nm', c.name || ('+' + c.phone)));
      b.appendChild(el('div', 'mute', '+' + c.phone + ' \\u00b7 ' + c.order_count + ' order(s)'));
      b.onclick = function(){ $('nvPhone').value = c.phone; box.textContent = ''; $('nvText').focus(); };
      box.appendChild(b);
    });
  }
  function sendNew(){
    var phone = normPhone($('nvPhone').value), text = $('nvText').value.trim(), biz = $('nvBiz').value.trim(), btn = $('nvSend');
    if (!phone) { $('nvErr').textContent = 'Enter a valid phone number (10 digits, or with country code).'; return; }
    if (!biz) { $('nvErr').textContent = 'Enter the business name.'; return; }
    if (!text) { $('nvErr').textContent = 'Type your message.'; return; }
    btn.disabled = true; btn.textContent = 'Sending...'; $('nvErr').textContent = '';
    api('/messages/first', { method:'POST', body: JSON.stringify({ to: phone, businessName: biz, message: text }) })
      .then(function(){ return loadInbox().catch(function(){}).then(function(){ openChat(phone); }); })
      .catch(function(e){ $('nvErr').textContent = 'Not sent: ' + e.message; })
      .then(function(){ btn.disabled = false; btn.textContent = 'Send'; });
  }

  function show(loggedIn){
    $('loginView').classList.toggle('hidden', loggedIn);
    $('appView').classList.toggle('hidden', !loggedIn);
    $('refresh').classList.toggle('hidden', !loggedIn);
    $('logout').classList.toggle('hidden', !loggedIn);
    $('fab').classList.toggle('hidden', !loggedIn);
    $('sound').classList.toggle('hidden', !loggedIn);
    $('sound').textContent = 'Sound: ' + (soundOn ? 'On' : 'Off');
    if (!loggedIn) { closePanel(); current = null; }
  }
  function logout(){ clearKey(); stopPolling(); lastParts = null; show(false); $('loginErr').textContent = 'Please enter the admin key.'; }
  function login(){
    var k = $('key').value.trim();
    if (!k) return;
    setKey(k); $('loginErr').textContent = '';
    api('/orders').then(function(){
      $('key').value = ''; show(true);
      startPolling();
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


  // ----- live updates: ask "what changed?" every 5 s, reload only that part -----
  var lastParts = null, polls = 0, failures = 0;
  function pollOnce(){
    if (document.hidden || !getKey()) return Promise.resolve();
    return api('/events').then(function(r){
      failures = 0; polls++;
      var p = r.parts, o = lastParts; lastParts = p;
      if (!o) return;
      var jobs = [];
      var full = polls % 12 === 0;   // safety refresh about once a minute
      if (full || p.orders !== o.orders) jobs.push(api('/orders').then(function(x){ orders = x.orders || []; business = x.businessName || business; render(); }));
      if (full || p.messages !== o.messages || p.handoffs !== o.handoffs) jobs.push(loadInbox());
      if (full || p.notifications !== o.notifications) jobs.push(loadNotifs());
      if (current && (p.messages !== o.messages)) jobs.push(loadThread(false));
      return Promise.all(jobs);
    }).catch(function(e){ failures++; });
  }
  function startPolling(){
    stopPolling(); lastParts = null; polls = 0;
    timer = true;
    pollOnce().then(function(){ if (timer) tick(); });   // first call only records the starting point
    function tick(){
      timer = setTimeout(function(){
        pollOnce().then(function(){ if (timer) tick(); });
      }, failures ? Math.min(5000 * Math.pow(2, failures), 60000) : 5000);
    }
  }
  function stopPolling(){ clearTimeout(timer); timer = null; }
  document.addEventListener('visibilitychange', function(){ if (!document.hidden && timer) pollOnce(); });

  $('loginBtn').onclick = login;
  $('key').onkeydown = function(e){ if (e.key === 'Enter') login(); };
  $('refresh').onclick = load;
  $('logout').onclick = logout;
  $('search').oninput = renderList;
  $('mCancel').onclick = function(){ $('modal').classList.add('hidden'); };
  $('mSend').onclick = send;
  $('fab').onclick = function(){ $('panel').classList.contains('hidden') ? openPanel() : closePanel(); };
  $('sound').onclick = function(){
    soundOn = !soundOn; try { localStorage.setItem('sound', soundOn ? 'on' : 'off'); } catch(e){}
    $('sound').textContent = 'Sound: ' + (soundOn ? 'On' : 'Off'); if (soundOn) beep();
  };
  $('pClose').onclick = closePanel;
  $('pNew').onclick = openNew;
  $('nvBack').onclick = function(){ showView('listView'); };
  $('nvPhone').oninput = renderMatches;
  $('nvSend').onclick = sendNew;
  $('nvBiz').oninput = renderPreview;
  $('nvText').addEventListener('input', renderPreview);
  $('chMenuBtn').onclick = function(e){ e.stopPropagation(); $('chMenu').classList.toggle('hidden'); };
  document.addEventListener('click', function(){ $('chMenu').classList.add('hidden'); });
  $('chClear').onclick = function(){
    if (!current || !confirm('Clear all messages in this chat from the dashboard? The customer keeps their own copy on WhatsApp.')) return;
    var p = current;
    api('/conversations/' + encodeURIComponent(p) + '/clear', { method:'POST', body:'{}' })
      .then(function(){ return loadThread(true); }).then(loadInbox)
      .catch(function(e){ $('chErr').textContent = e.message; });
  };
  $('chDelete').onclick = function(){
    if (!current || !confirm('Delete this chat? Its messages are removed from the dashboard and any help request is closed (the bot answers this customer again). Orders are kept.')) return;
    var p = current;
    api('/conversations/' + encodeURIComponent(p) + '/delete', { method:'POST', body:'{}' })
      .then(function(){ backToList(); return loadInbox(); })
      .catch(function(e){ $('chErr').textContent = e.message; });
  };
  $('chBack').onclick = backToList;
  $('tabChats').onclick = function(){ setTab('chats'); };
  $('tabOrders').onclick = function(){ setTab('orders'); };
  $('markAll').onclick = function(){ api('/notifications/read', { method:'POST', body: JSON.stringify({ all: true }) }).then(loadNotifs).catch(function(e){ alert(e.message); }); };
  document.onkeydown = function(e){ if (e.key === 'Escape') closePanel(); };
  $('chSend').onclick = sendChat;
  $('chToggle').onclick = toggleChat;
  $('chText').onkeydown = function(e){ if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendChat(); };

  if (getKey()) {
    api('/orders').then(function(){
      show(true); startPolling(); return load();
    }).catch(function(){ show(false); });
  }
})();
</script>
</body>
</html>`;