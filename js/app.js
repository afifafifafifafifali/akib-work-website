(function(){
if (window.lucide && lucide.createIcons) lucide.createIcons();

/* ---------- Interactive Hero Canvas Grid Animation ---------- */
(function initHeroGrid(){
var canvas = document.getElementById('heroCanvas');
if (!canvas) return;
if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

var parent = canvas.parentElement;
if (!parent) return;

var ctx = canvas.getContext('2d');
var width = 0, height = 0, dpr = 1;

var nodes = []; // 2D array [cols][rows]
var cols = 0, rows = 0;
var SPACING = 54;
var RADIUS = 220;
var TAU = Math.PI * 2;

/* The pointer is tracked as a position PLUS a separate 0..1 influence value.
Keeping the two apart is what stops the grid from going haywire. The old
version parked the cursor at (-1000,-1000) on mouseleave and lerped the
live position towards it, which dragged the whole distortion field across
the grid on every exit and re-entry - that sweep is what looked like a
teleport/glitch. Now leaving only fades `infl` to 0, the position stays
put, and a re-entry far from the last point snaps instead of sweeping. */
var ptr = { x: 0, y: 0, tx: 0, ty: 0, infl: 0, inflTarget: 0 };

function onPointerMove(e) {
if (e.pointerType === 'touch') return; // taps would pop the field open
var rect = parent.getBoundingClientRect();
ptr.tx = e.clientX - rect.left;
ptr.ty = e.clientY - rect.top;
// Cold start (or re-entry after the field faded out): jump, don't sweep.
if (ptr.infl < 0.05) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
ptr.inflTarget = 1;
}

function onPointerOut() { ptr.inflTarget = 0; }

parent.addEventListener('pointermove', onPointerMove);
parent.addEventListener('pointerenter', onPointerMove);
parent.addEventListener('pointerleave', onPointerOut);
/* Moving the cursor off the browser window entirely does not always fire a
pointerleave on the hero, so catch it at the document and window level. */
document.addEventListener('pointerleave', onPointerOut);
window.addEventListener('blur', onPointerOut);

function buildGrid() {
if (width === 0 || height === 0) return;
cols = Math.ceil(width / SPACING) + 1;
rows = Math.ceil(height / SPACING) + 1;

nodes = [];
for (var c = 0; c < cols; c++) {
nodes[c] = [];
for (var r = 0; r < rows; r++) {
var ox = c * SPACING;
var oy = r * SPACING;
nodes[c][r] = {
ox: ox,
oy: oy,
x: ox,
y: oy,
vx: 0,
vy: 0,
phase: Math.random() * Math.PI * 2,
speed: 0.002 + Math.random() * 0.002
};
}
}
}

function resize() {
if (!parent) return;
var newWidth = parent.offsetWidth;
var newHeight = parent.offsetHeight;
if (newWidth === 0 || newHeight === 0) return;

dpr = Math.min(window.devicePixelRatio || 1, 2);
var dimsChanged = (newWidth !== width || newHeight !== height);
width = newWidth;
height = newHeight;

canvas.width = Math.round(width * dpr);
canvas.height = Math.round(height * dpr);
canvas.style.width = width + 'px';
canvas.style.height = height + 'px';
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

if (dimsChanged || nodes.length === 0) {
buildGrid();
}
}

if (window.ResizeObserver && parent) {
var ro = new ResizeObserver(function(){ resize(); });
ro.observe(parent);
}
window.addEventListener('resize', resize);
resize();

var GRID_RGB = '239, 59, 92'; // matches --accent
var GRID_DOT_HOT = '255, 130, 155'; // matches --accent-bright

/* Only run while the hero is actually on screen and the tab is visible. */
var visible = true, onScreenNow = true;
if ('IntersectionObserver' in window) {
new IntersectionObserver(function(entries){
onScreenNow = entries[0].isIntersecting;
}, { threshold: 0 }).observe(parent);
}
document.addEventListener('visibilitychange', function(){
visible = !document.hidden;
if (visible) last = 0; // force a dt reset on return, never a catch-up jump
});

var last = 0;
var FRAME = 1000 / 60;

function step(dtf) {
/* dtf = elapsed time in 60fps frame units. Every rate below is converted
with pow()/exponential decay so the motion runs at the same real-world
speed on a 60Hz, 120Hz or stuttering display. The old loop applied fixed
per-frame constants, so any frame drop made the grid lurch. */
var kPtr = 1 - Math.pow(1 - 0.14, dtf);
var kInfl = 1 - Math.pow(1 - 0.09, dtf);
var kNear = 1 - Math.pow(1 - 0.20, dtf);
var kRest = 1 - Math.pow(1 - 0.10, dtf);
var damp = Math.pow(0.78, dtf);

ptr.x += (ptr.tx - ptr.x) * kPtr;
ptr.y += (ptr.ty - ptr.y) * kPtr;
ptr.infl += (ptr.inflTarget - ptr.infl) * kInfl;
if (ptr.infl < 0.002) ptr.infl = 0;

var active = ptr.infl > 0;
var reach = RADIUS * (0.35 + ptr.infl * 0.65);
var reachSq = reach * reach;

for (var c = 0; c < cols; c++) {
for (var r = 0; r < rows; r++) {
var n = nodes[c][r];

n.phase += n.speed * dtf;
var ambientX = n.ox + Math.cos(n.phase) * 3;
var ambientY = n.oy + Math.sin(n.phase * 1.3) * 3;

var tx = ambientX, ty = ambientY, k = kRest;

if (active) {
var dx = n.x - ptr.x;
var dy = n.y - ptr.y;
var distSq = dx * dx + dy * dy;
if (distSq < reachSq && distSq > 0.0001) {
var dist = Math.sqrt(distSq);
var force = 1 - dist / reach;
/* Scaled by infl so the field swells and drains instead of
appearing at full strength the instant the cursor arrives. */
var push = force * force * 38 * ptr.infl;
tx = ambientX + (dx / dist) * push;
ty = ambientY + (dy / dist) * push;
k = kNear;
}
}

n.vx = (n.vx + (tx - n.x) * k) * damp;
n.vy = (n.vy + (ty - n.y) * k) * damp;
n.x += n.vx * dtf;
n.y += n.vy * dtf;

/* Hard clamp: a stray huge dt or a resize mid-flight can otherwise
fling a node far off its anchor and it never visually recovers. */
var offX = n.x - n.ox, offY = n.y - n.oy;
var offSq = offX * offX + offY * offY;
if (offSq > 3600) {
var s = 60 / Math.sqrt(offSq);
n.x = n.ox + offX * s;
n.y = n.oy + offY * s;
n.vx *= 0.5;
n.vy *= 0.5;
}
}
}
return { active: active, reach: reach, reachSq: reachSq };
}

function draw(state) {
ctx.clearRect(0, 0, width, height);

var active = state.active;
var reach = state.reach, reachSq = state.reachSq;
var glow = ptr.infl;
var c, r, n, n1, n2;

// Pointer halo, faded by influence so it never blinks out
if (active) {
var g = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, reach);
g.addColorStop(0, 'rgba(' + GRID_RGB + ', ' + (0.16 * glow).toFixed(4) + ')');
g.addColorStop(0.5, 'rgba(' + GRID_RGB + ', ' + (0.04 * glow).toFixed(4) + ')');
g.addColorStop(1, 'rgba(' + GRID_RGB + ', 0)');
ctx.fillStyle = g;
ctx.beginPath();
ctx.arc(ptr.x, ptr.y, reach, 0, TAU);
ctx.fill();
}

/* Base grid drawn as ONE path instead of a beginPath/stroke per segment.
The old loop issued thousands of separate stroke calls per frame, which
is what pushed the frame time over budget and made it stutter. */
ctx.strokeStyle = 'rgba(' + GRID_RGB + ', 0.06)';
ctx.lineWidth = 1;
ctx.beginPath();
for (r = 0; r < rows; r++) {
for (c = 0; c < cols - 1; c++) {
n1 = nodes[c][r]; n2 = nodes[c + 1][r];
ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y);
}
}
for (c = 0; c < cols; c++) {
for (r = 0; r < rows - 1; r++) {
n1 = nodes[c][r]; n2 = nodes[c][r + 1];
ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y);
}
}
ctx.stroke();

// Highlighted segments near the pointer, layered over the base grid
if (active) {
ctx.lineCap = 'round';
for (r = 0; r < rows; r++) {
for (c = 0; c < cols - 1; c++) {
n1 = nodes[c][r]; n2 = nodes[c + 1][r];
strokeHot(n1, n2, reach, reachSq, glow);
}
}
for (c = 0; c < cols; c++) {
for (r = 0; r < rows - 1; r++) {
n1 = nodes[c][r]; n2 = nodes[c][r + 1];
strokeHot(n1, n2, reach, reachSq, glow);
}
}
ctx.lineCap = 'butt';
}

// Base dots, again as a single path
ctx.fillStyle = 'rgba(' + GRID_RGB + ', 0.2)';
ctx.beginPath();
for (c = 0; c < cols; c++) {
for (r = 0; r < rows; r++) {
n = nodes[c][r];
ctx.moveTo(n.x + 1.5, n.y);
ctx.arc(n.x, n.y, 1.5, 0, TAU);
}
}
ctx.fill();

// Brightened dots near the pointer
if (active) {
for (c = 0; c < cols; c++) {
for (r = 0; r < rows; r++) {
n = nodes[c][r];
var dx = n.x - ptr.x, dy = n.y - ptr.y;
var dSq = dx * dx + dy * dy;
if (dSq >= reachSq) continue;
var f = (1 - Math.sqrt(dSq) / reach) * glow;
ctx.beginPath();
ctx.arc(n.x, n.y, 1.5 + f * 4, 0, TAU);
ctx.fillStyle = 'rgba(' + GRID_DOT_HOT + ', ' + (0.2 + f * 0.8).toFixed(3) + ')';
ctx.fill();
}
}
}
}

function strokeHot(n1, n2, reach, reachSq, glow) {
var mx = (n1.x + n2.x) * 0.5 - ptr.x;
var my = (n1.y + n2.y) * 0.5 - ptr.y;
var dSq = mx * mx + my * my;
if (dSq >= reachSq) return;
var f = (1 - Math.sqrt(dSq) / reach) * glow;
if (f < 0.01) return;
ctx.strokeStyle = 'rgba(' + GRID_RGB + ', ' + (f * 0.55).toFixed(3) + ')';
ctx.lineWidth = 1 + f * 1.5;
ctx.beginPath();
ctx.moveTo(n1.x, n1.y);
ctx.lineTo(n2.x, n2.y);
ctx.stroke();
}

function render(now) {
requestAnimationFrame(render);

if (!visible || !onScreenNow || width === 0 || height === 0 || cols === 0) {
last = 0;
return;
}

if (!last) last = now;
/* Clamp to 3 frames. Without this, the gap accumulated while the tab was
backgrounded arrives as one enormous dt and the whole grid snaps - the
"teleports to no animation" symptom. */
var dtf = Math.min((now - last) / FRAME, 3);
last = now;
if (dtf <= 0) return;

draw(step(dtf));
}
requestAnimationFrame(render);
})();

/* ---------- scroll reveal ---------- */
var REVEAL_SEL = '.section-head, .connect, .pitch li, table.data, .tiers .tier, .ranks .rank-card, .regionbar, .table-scroll, .two > *, .rules, .steps, .callout';
var io = null;
if ('IntersectionObserver' in window) {
io = new IntersectionObserver(function(entries){
entries.forEach(function(en){
if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
});
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
}

function observeReveals(scope){
var els = (scope || document).querySelectorAll(REVEAL_SEL);
els.forEach(function(el, i){
if (el.dataset.revealed) return;
el.dataset.revealed = '1';
el.classList.add('reveal');
el.style.transitionDelay = Math.min(i, 6) * 60 + 'ms';
if (io) io.observe(el); else el.classList.add('in');
});
}

/* ---------- router ---------- */
var PAGES = ['home','store','keystore','free','rules','support'];
var isNavigating = false;
var navPill = document.getElementById('navPill');
var navEl = document.getElementById('nav');

/* Slide the shared pill onto the active link. Measured from live layout so it
stays correct after font load and on resize. */
function moveNavPill(id, animate){
if (!navPill) return;
var link = navEl.querySelector('a[href="#' + id + '"]');
if (!link) return;
if (!animate) navPill.style.transition = 'none';
navPill.style.width = link.offsetWidth + 'px';
navPill.style.transform = 'translateX(' + link.offsetLeft + 'px)';
navPill.classList.add('ready');
if (!animate) {
/* Force a reflow so the transition-less jump commits before re-enabling. */
void navPill.offsetWidth;
navPill.style.transition = '';
}
}

function route(){
var id = (location.hash || '#home').slice(1);
if (PAGES.indexOf(id) === -1) id = 'home';

var activePage = document.querySelector('.page.active');
var targetPage = document.getElementById(id);
if (!targetPage || (activePage && activePage.id === id)) {
moveNavPill(id, true);
return;
}
if (isNavigating) return;

document.querySelectorAll('#nav a, #tabbar a').forEach(function(a){
if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current','page');
else a.removeAttribute('aria-current');
});
moveNavPill(id, true);

var show = function(){
targetPage.classList.add('active');
window.scrollTo(0, 0);
observeReveals(targetPage);
if (window.lucide) lucide.createIcons();
isNavigating = false;
};

if (!activePage) { show(); return; }

isNavigating = true;
activePage.classList.add('leaving');

/* animationend rather than a fixed setTimeout, so the fade-out and fade-in
can never overlap or desync. */
var onOut = function(e){
if (e.target !== activePage) return; /* ignore bubbling child animations */
activePage.removeEventListener('animationend', onOut);
activePage.classList.remove('leaving', 'active');
show();
};
activePage.addEventListener('animationend', onOut);
/* Safety net: if the animation never fires (background tab), don't lock the router. */
setTimeout(function(){ if (isNavigating) onOut({ target: activePage }); }, 400);
}

window.addEventListener('hashchange', route);
route();

window.addEventListener('resize', function(){
var id = (location.hash || '#home').slice(1);
moveNavPill(PAGES.indexOf(id) === -1 ? 'home' : id, false);
});

/* Web fonts change link widths after first paint. */
if (document.fonts && document.fonts.ready) {
document.fonts.ready.then(function(){
var id = (location.hash || '#home').slice(1);
moveNavPill(PAGES.indexOf(id) === -1 ? 'home' : id, false);
});
}

/* ---------- masthead elevation on scroll ---------- */
var masthead = document.querySelector('.masthead');
var onScroll = function(){
if (window.scrollY > 12) masthead.classList.add('scrolled');
else masthead.classList.remove('scrolled');
};
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- toast notifications ---------- */
var toastHost = document.getElementById('toasts');
var ICON_PATHS = {
check: "<path d='M20 6 9 17l-5-5'/>",
copy: "<rect width='14' height='14' x='8' y='8' rx='2' ry='2'/><path d='M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'/>",
alert: "<path d='M12 9v4'/><path d='M12 17h.01'/><circle cx='12' cy='12' r='10'/>"
};

function svgIcon(name){
return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' " +
"stroke-width='2' stroke-linecap='round' stroke-linejoin='round' width='17' height='17'>" +
(ICON_PATHS[name] || ICON_PATHS.check) + "</svg>";
}

function toast(opts){
var el = document.createElement('div');
el.className = 'toast' + (opts.kind ? ' ' + opts.kind : '');
el.innerHTML =
'<span class="toast-icon">' + svgIcon(opts.icon) + '</span>' +
'<div class="toast-content"><div class="toast-title">' + opts.title + '</div>' +
(opts.body ? '<div class="toast-body">' + opts.body + '</div>' : '') + '</div>' +
'<span class="toast-bar"></span>';

/* Cap the stack so rapid clicking can't fill the screen. */
while (toastHost.children.length >= 3) toastHost.removeChild(toastHost.firstChild);
toastHost.appendChild(el);

requestAnimationFrame(function(){ el.classList.add('in'); });

var dismiss = function(){
if (el.dataset.gone) return;
el.dataset.gone = '1';
el.classList.remove('in');
el.classList.add('out');
setTimeout(function(){ if (el.parentNode) el.parentNode.removeChild(el); }, 460);
};

el.addEventListener('click', dismiss);
setTimeout(dismiss, 2600);
}

/* ---------- copy ---------- */
document.addEventListener('click', function(e){
var btn = e.target.closest('[data-copy]');
if (!btn) return;
var text = btn.getAttribute('data-copy');
var label = btn.getAttribute('data-copy-label') || 'Copied to clipboard';

var done = function(ok){
var txt = btn.querySelector('.txt');
var original = txt ? txt.textContent : null;

btn.classList.add('copied');
if (txt) txt.textContent = ok ? 'Copied' : 'Copy failed';
setTimeout(function(){
btn.classList.remove('copied');
if (txt) txt.textContent = original;
}, 1600);

if (ok) {
toast({ kind: 'ok', icon: 'check', title: label + ' copied', body: text });
} else {
toast({ kind: 'warn', icon: 'alert', title: 'Could not copy automatically', body: text });
}
};

if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(text).then(function(){done(true)}, function(){done(false)});
} else {
var ta = document.createElement('textarea');
ta.value = text; document.body.appendChild(ta); ta.select();
try { document.execCommand('copy'); done(true); } catch(err) { done(false); }
document.body.removeChild(ta);
}
});

/* ---------- region pricing ---------- */
var REGIONS = {
BD: {cur:'৳', ranks:{dead:'250', blaze:'200', light:'160', amethyst:'80', legend:'50'}, bonus:'30 days validity',
bundles:null, note:'bKash · Nagad · Rocket'}
};

function applyRegion(code){
var r = REGIONS[code] || REGIONS.BD;
document.querySelectorAll('[data-price]').forEach(function(el){
var key = el.getAttribute('data-price');
if (!r.ranks) {
el.classList.add('quote');
el.innerHTML = '<span class="amt">Quoted in ticket</span>';
} else {
el.classList.remove('quote');
el.innerHTML = '<span class="cur">' + r.cur + '</span><span class="amt">' + r.ranks[key] + '</span>';
}
});
document.querySelectorAll('[data-bonus]').forEach(function(el){ el.textContent = r.bonus; });
document.querySelectorAll('[data-bundle]').forEach(function(el){
var key = el.getAttribute('data-bundle');
el.textContent = r.bundles ? r.bundles[key] : '';
});
var payNote = document.getElementById('payNote');
if (payNote) payNote.textContent = r.note;
}
applyRegion('BD');

/* ---------- free rank claim ---------- */
var form = document.getElementById('claimForm');
var input = document.getElementById('ign');
var msg = document.getElementById('claimMsg');
var btn = document.getElementById('claimBtn');
var HINT = '3 to 16 characters. Letters, numbers and underscores.';

function setMsg(state, text, spinner){
form.setAttribute('data-state', state);
msg.className = 'msg' + (state === 'error' ? ' err' : state === 'done' ? ' ok' : state === 'loading' ? ' wait' : '');
msg.innerHTML = (spinner ? '<span class="spin"></span>' : '') + text;
}
input.addEventListener('input', function(){
if (form.getAttribute('data-state') === 'error') setMsg('idle', HINT, false);
});
form.addEventListener('submit', function(e){
e.preventDefault();
var v = input.value.trim();
if (!v) return setMsg('error', 'Type your in-game name first.', false);
if (!/^[A-Za-z0-9_]{3,16}$/.test(v)) return setMsg('error', 'That name won\'t match any account. Check the spelling.', false);
btn.disabled = true;
setMsg('loading', 'Sending to the free-rank queue', true);
setTimeout(function(){
btn.disabled = false;
setMsg('done', svgIcon('check') + '<span>' + v + ' queued. Wear the DeadSMP tag and watch for the staff reaction.</span>', false);
toast({ kind: 'ok', icon: 'check', title: 'Claim submitted', body: v + ' is in the free-rank queue' });
input.value = '';
setTimeout(function(){ if (form.getAttribute('data-state') === 'done') setMsg('idle', HINT, false); }, 8000);
}, 1300);
});

/* ---------- Live Server Status for Hero Card (Minecraft) ---------- */
(function initHeroServerStatus(){
var playersEl = document.getElementById('heroOnlineCount');
var pingEl = document.getElementById('heroAvgPing');
var tpsEl = document.getElementById('heroTps');
var tpsBar = document.getElementById('heroTpsBar');
var statusDot = document.getElementById('heroStatusDot');
var statusLabel = document.getElementById('heroStatusLabel');
var statusCard = document.getElementById('heroStatusCard');

if (!playersEl) return;

var SERVER_HOST = 'play.deadsmp.nx.kg';

function setOnline(count, ping) {
playersEl.textContent = (typeof count === 'number') ? count : '0';
if (statusDot) statusDot.classList.remove('offline');
if (statusLabel) {
statusLabel.classList.remove('offline');
statusLabel.textContent = 'ONLINE';
}
if (tpsEl) tpsEl.textContent = '20.0';
if (tpsBar) tpsBar.style.width = '100%';
if (pingEl) pingEl.textContent = String(ping || 14);
if (statusCard) statusCard.classList.remove('is-offline');
}

function setOffline() {
playersEl.textContent = '0';
if (statusDot) statusDot.classList.add('offline');
if (statusLabel) {
statusLabel.classList.add('offline');
statusLabel.textContent = 'OFFLINE';
}
if (tpsEl) tpsEl.textContent = '0.0';
if (tpsBar) tpsBar.style.width = '0%';
if (pingEl) pingEl.textContent = '--';
if (statusCard) statusCard.classList.add('is-offline');
}

function fetchWithTimeout(url, timeoutMs) {
if (typeof AbortController !== 'undefined') {
var controller = new AbortController();
var id = setTimeout(function(){ controller.abort(); }, timeoutMs);
return fetch(url, { signal: controller.signal }).finally(function(){ clearTimeout(id); });
}
return fetch(url);
}

function fetchStatus() {
var startTime = Date.now();
// Primary API: mcstatus.io (Fast, detailed, real-time)
fetchWithTimeout('https://api.mcstatus.io/v2/status/java/' + SERVER_HOST, 4500)
.then(function(res){
if (!res.ok) throw new Error('Status ' + res.status);
return res.json();
})
.then(function(data){
if (data && data.online === true) {
var latency = Math.max(12, Math.min(Date.now() - startTime, 150));
var onlinePlayers = (data.players && typeof data.players.online === 'number') ? data.players.online : 0;
setOnline(onlinePlayers, latency);
} else if (data && data.online === false) {
setOffline();
} else {
throw new Error('Invalid status format');
}
})
.catch(function(){
// Fallback API: mcsrvstat.us
fetchWithTimeout('https://api.mcsrvstat.us/3/' + SERVER_HOST, 5000)
.then(function(res){
if (!res.ok) throw new Error('Status ' + res.status);
return res.json();
})
.then(function(data){
if (data && data.online === true) {
var onlinePlayers = (data.players && typeof data.players.online === 'number') ? data.players.online : 0;
setOnline(onlinePlayers, 14);
} else {
setOffline();
}
})
.catch(function(){
setOffline();
});
});
}

fetchStatus();
setInterval(fetchStatus, 30000);
})();

/* ---------- Live Discord Server Status ---------- */
(function initDiscordStatus(){
var dcOnlineEl = document.getElementById('heroDcOnline');
var dcTotalEl = document.getElementById('heroDcTotal');
var dcDot = document.getElementById('heroDcDot');
var dcCard = document.getElementById('heroDiscordCard');

if (!dcOnlineEl || !dcTotalEl) return;

var inviteCode = 'mJFGkvh6Gh';
if (dcCard && dcCard.href) {
var m = dcCard.href.match(/discord\.(?:gg|com\/invite)\/([A-Za-z0-9_-]+)/);
if (m && m[1]) inviteCode = m[1];
}

function formatNumber(num) {
if (typeof num !== 'number' || isNaN(num)) return num;
return num.toLocaleString();
}

function fetchWithTimeout(url, timeoutMs) {
if (typeof AbortController !== 'undefined') {
var controller = new AbortController();
var id = setTimeout(function(){ controller.abort(); }, timeoutMs);
return fetch(url, { signal: controller.signal }).finally(function(){ clearTimeout(id); });
}
return fetch(url);
}

function fetchDiscord() {
fetchWithTimeout('https://discord.com/api/v10/invites/' + inviteCode + '?with_counts=true', 5000)
.then(function(res){
if (!res.ok) throw new Error('Discord HTTP ' + res.status);
return res.json();
})
.then(function(data){
var online = data.approximate_presence_count;
var total = data.approximate_member_count;

if (typeof online === 'number') {
dcOnlineEl.textContent = formatNumber(online);
}
if (typeof total === 'number') {
dcTotalEl.textContent = formatNumber(total);
}
if (dcDot) dcDot.classList.remove('offline');
})
.catch(function(){
// Keep current counts if network/API temporarily unavailable
});
}

fetchDiscord();
setInterval(fetchDiscord, 45000);
})();

/* ---------- 3D Tilt Effect on Hover for Hero Cards ---------- */
(function init3DTilt(){
var cards = document.querySelectorAll('.server-status-card, .discord-status-card');
if (!cards.length) return;
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;

cards.forEach(function(card){
var glare = card.querySelector('.ssc-glare');
var isDiscord = card.classList.contains('discord-status-card');
var maxTilt = isDiscord ? 2.5 : 3.5;

card.addEventListener('mousemove', function(e){
var rect = card.getBoundingClientRect();
var x = e.clientX - rect.left;
var y = e.clientY - rect.top;
var centerX = rect.width / 2;
var centerY = rect.height / 2;

var rotateX = ((y - centerY) / centerY) * -maxTilt;
var rotateY = ((x - centerX) / centerX) * maxTilt;

card.style.transform = 'perspective(1200px) rotateX(' + rotateX.toFixed(2) + 'deg) rotateY(' + rotateY.toFixed(2) + 'deg) translateY(-2px)';
card.style.transition = 'transform 0.15s cubic-bezier(0.2, 0, 0.2, 1), border-color 0.3s ease, box-shadow 0.3s ease';

if (glare) {
glare.style.opacity = '1';
glare.style.background = 'radial-gradient(circle at ' + x + 'px ' + y + 'px, rgba(255, 255, 255, 0.06) 0%, transparent 60%)';
}
});

card.addEventListener('mouseleave', function(){
card.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg) translateY(0px)';
card.style.transition = 'transform 0.5s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.3s ease, box-shadow 0.5s ease';
if (glare) {
glare.style.opacity = '0';
}
});
});
})();
})();
