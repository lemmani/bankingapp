/* WakaWaka SL accounts: WhatsApp sign-in, visitor personas, organiser event submissions.
   Backend: Convex (see backend/). Until CONVEX_URL is set, accounts are off and the map works as before. */
(function () {
'use strict';
// The Convex deployment URL, e.g. https://happy-animal-123.convex.cloud (from `npx convex deploy` in backend/).
let CONVEX_URL = 'https://hallowed-wildcat-457.convex.cloud';
// Local testing only: on localhost a URL saved in localStorage takes over.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('waka.convexUrl')) CONVEX_URL = localStorage.getItem('waka.convexUrl');

// 14 personas; the avatars come from promo/avatars-3d (thumbnails in avatars/thumbs/). A user's `persona` is the avatar id, e.g. gen-z-female.
const PERSONAS = [
  ['slay-queen', 'Baddie', 'Fashion, beauty, social media and nightlife', ['']],
  ['tech-bro', 'Tech Bro', 'Technology, innovation and startups', ['']],
  ['rich-kid', 'Rich Kid', 'Luxury, entertainment and networking', ['female', 'male']],
  ['house-pikin', 'House Pikin', 'Rarely goes out, always indoors', ['female', 'male']],
  ['sugar-daddy', 'Sugar Daddy', 'Over 40 and spends big', ['']],
  ['9-to-5er', '9–5er', 'Office life, living for the weekend', ['female', 'male']],
  ['eastend-man', 'Eastend Man', 'Street-tough East End', ['']],
  ['gen-z', 'Gen Z', 'Trends, TikTok and good vibes', ['female', 'male']],
  ['jc', 'JC (Just Came)', 'Back home for December', ['female', 'male']],
  ['expat', 'Expat', 'Working in Sierra Leone', ['female', 'male']],
  ['entrepreneur', 'Entrepreneur', 'Building a business', ['female', 'male']],
  ['tourist', 'Tourist', 'Exploring Sierra Leone', ['female', 'male']],
  ['influencer', 'Influencer', 'Always on camera', ['female', 'male']],
  ['student', 'Student', 'University and college', ['male']],
];
// one entry per avatar: [avatar id, persona name, description]
const AVATARS = PERSONAS.flatMap(([id, name, life, vs]) => vs.map((x) => [x ? id + '-' + x : id, name, life]));
const CATS = [['party', 'Party'], ['fest', 'Festival'], ['culture', 'Culture'], ['sport', 'Sport'], ['trip', 'Trip']];
const head = (id) => 'avatars/thumbs/' + id + '-head.webp';

const ACC = window.ACC = { enabled: !!CONVEX_URL && !!window.convex, user: null, token: localStorage.getItem('waka.token'), PERSONAS, AVATARS, CATS };
ACC.locked = () => ACC.enabled && !ACC.token;
if (!ACC.enabled) return;
const client = ACC.client = new convex.ConvexHttpClient(CONVEX_URL);
const errText = (e) => (e && e.data) || (e && e.message || 'Something went wrong').replace(/^\[.*?\]\s*/, '').replace(/^(Server Error|Uncaught ConvexError:)\s*/, '').split('\n')[0];
ACC.q = (f, a) => client.query(f, a || {});
ACC.m = (f, a) => client.mutation(f, a || {});
ACC.a = (f, a) => client.action(f, a || {});
const tok = () => ({ token: ACC.token });

/* ---------- styles ---------- */
const css = document.createElement('style');
css.textContent = `
.accbtn{position:absolute;z-index:3100;top:16px;right:14px;display:flex;align-items:center;gap:8px;height:44px;padding:0 14px 0 6px;border:0;border-radius:999px;background:var(--green);color:#fff;font:800 15px Overpass,sans-serif;box-shadow:0 3px 0 #11802a,0 6px 14px #0003;cursor:pointer}
.accbtn.out{padding:0 16px}
.accbtn img{width:34px;height:34px;border-radius:50%;background:#fff;object-fit:cover}
.accbtn .ini{width:34px;height:34px;border-radius:50%;background:#fff;color:var(--green);display:grid;place-items:center;font-size:16px}
@media(max-width:700px){.accbtn{top:66px;right:8px;height:40px}.accbtn span.nm{display:none}.accbtn{padding:0 6px}.accbtn.out{padding:0 12px}}
dialog.acc{border:0;border-radius:16px;padding:0;width:min(460px,calc(100vw - 24px));max-height:calc(100dvh - 32px);background:var(--panel,#fff);color:var(--ink,#10241a);box-shadow:0 20px 60px #0006;font-family:Overpass,sans-serif}
dialog.acc::backdrop{background:#0a1a1299}
dialog.acc.wide{width:min(720px,calc(100vw - 24px))}
.acc .in{padding:22px 22px 20px;overflow-y:auto;max-height:calc(100dvh - 32px);box-sizing:border-box}
.acc h2{margin:0 36px 4px 0;font-size:22px;line-height:1.15}.acc h3{margin:18px 0 6px;font-size:16px}
.acc p.hint{margin:4px 0 14px;color:var(--mute,#5b6b62);font-size:14px}
.acc label{display:block;font-weight:700;font-size:14px;margin:12px 0 5px}
.acc label small{font-weight:400;color:var(--mute,#5b6b62)}
.acc input,.acc select,.acc textarea{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:10px;border:1.5px solid var(--line,#c9d8ce);background:light-dark(#fff,#0f1d16);color:inherit;font:16px Overpass,sans-serif}
.acc textarea{min-height:90px;resize:vertical}
.acc input:focus,.acc select:focus,.acc textarea:focus{outline:3px solid #1eb53a55;border-color:var(--green)}
.acc .row{display:flex;gap:10px}.acc .row>*{flex:1;min-width:0}
.acc .go{margin-top:16px;width:100%;padding:13px;border:0;border-radius:12px;background:var(--green);color:#fff;font:800 16px Overpass,sans-serif;cursor:pointer;box-shadow:0 3px 0 #11802a}
.acc .go[disabled]{opacity:.6;cursor:wait}
.acc .ghost{background:none;border:0;color:var(--blue,#0072c6);font:700 14px Overpass,sans-serif;cursor:pointer;padding:6px 0;text-decoration:underline}
.acc .err{color:#c0262d;font-weight:700;font-size:14px;margin-top:10px;min-height:1em}
.acc .ok{color:#11802a;font-weight:700;font-size:14px;margin-top:10px}
.acc .x{position:absolute;top:12px;right:12px;width:34px;height:34px;border-radius:50%;border:0;background:light-dark(#eef4f0,#1a2f23);color:inherit;font-size:20px;cursor:pointer;line-height:1}
.acc .types{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.acc .types button,.acc .pers button{border:2px solid var(--line,#c9d8ce);background:light-dark(#fff,#0f1d16);color:inherit;border-radius:12px;cursor:pointer;font:inherit;text-align:left}
.acc .types button{padding:12px}.acc .types b{display:block;font-size:16px}.acc .types span{font-size:13px;color:var(--mute,#5b6b62)}
.acc .types button[aria-pressed=true],.acc .pers button[aria-pressed=true]{border-color:var(--green);box-shadow:0 0 0 3px #1eb53a44}
.acc .pers{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
.acc .pers button{padding:6px;text-align:center}.acc .pers img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:10px;display:block}.acc .pers b{display:block;font-size:12px;margin-top:4px;line-height:1.15}
.acc .gender{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.acc .gender button{border:2px solid var(--line,#c9d8ce);background:light-dark(#fff,#0f1d16);color:inherit;border-radius:12px;padding:6px;cursor:pointer;font:inherit}.acc .gender img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:9px}.acc .gender b{display:block;margin-top:4px}.acc .gender button[aria-pressed=true]{border-color:var(--green);box-shadow:0 0 0 3px #1eb53a44}
.acc .card3d{margin-top:12px;text-align:center}.acc .card3d img{display:block;width:100%;max-width:340px;margin:0 auto;aspect-ratio:4/5;border-radius:16px;object-fit:cover;box-shadow:0 8px 24px #0004}.acc .card3d .life{margin:10px 0 0;font-size:15px;color:var(--mute,#5b6b62)}
.acc .soon{margin:22px 0 0;padding-top:14px;border-top:1px solid #ffffff22;text-align:center;font-weight:700;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}.acc .soonbtn{background:#e5312b;color:#fff;border:0;border-radius:999px;padding:8px 16px;font:inherit;font-weight:800;cursor:default}
.acc .pick{display:flex;gap:14px;align-items:flex-end;margin-bottom:10px}.acc .pick img{width:150px;aspect-ratio:3/4;border-radius:14px;object-fit:cover;flex:none;box-shadow:0 6px 18px #0003}.acc .pick b{display:block;font-size:20px}.acc .pick span{color:var(--mute,#5b6b62);font-size:14px}
@media(max-width:480px){.acc .pick img{width:120px}}
.acc .me{display:flex;gap:14px;align-items:center}.acc .me img{width:72px;height:72px;border-radius:50%}
.acc .tag{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.3px}
.acc .st-pending{background:#fff1c2;color:#7a5a00}.acc .st-approved{background:#d6f5dd;color:#11602a}.acc .st-rejected{background:#ffd9d6;color:#8a1a14}.acc .st-withdrawn{background:#e4e7ea;color:#4a545c}
.acc .evl{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:8px}
.acc .evl li{border:1.5px solid var(--line,#c9d8ce);border-radius:12px;padding:10px 12px;display:flex;gap:10px;align-items:flex-start}
.acc .evl img{width:54px;height:68px;object-fit:cover;border-radius:6px;flex:none}
.acc .evl .t{flex:1;min-width:0}.acc .evl b{display:block}.acc .evl small{display:block;color:var(--mute,#5b6b62)}
.acc .evl .note{color:#8a1a14;font-size:13px;margin-top:4px}
.acc .acts{display:flex;gap:12px;flex-wrap:wrap}
.lockcta{display:flex;align-items:center;gap:10px;margin-top:12px;padding:12px;border-radius:12px;background:light-dark(#eef4f0,#1a2f23);border:0;width:100%;color:inherit;font:inherit;text-align:left;cursor:pointer}
.lockcta b{display:block;font-size:15px}.lockcta span{font-size:13px;color:var(--mute,#5b6b62)}.lockcta i{font-style:normal;font-size:22px}
.lockcta:hover{outline:2px solid var(--green)}
`;
document.head.append(css);

/* ---------- small DOM helpers ---------- */
const h = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
};
let dlg = null;
function modal(wide) {
  if (dlg) dlg.remove();
  dlg = h('dialog', { class: 'acc' + (wide ? ' wide' : ''), 'aria-modal': 'true' });
  document.body.append(dlg);
  dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  ['pointerdown', 'wheel'].forEach((t) => dlg.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
  return dlg;
}
function show(content, wide) {
  const d = dlg && !!wide === dlg.classList.contains('wide') ? dlg : modal(wide);
  d.replaceChildren(h('div', { class: 'in' }, h('button', { class: 'x', 'aria-label': 'Close', onclick: () => d.close() }, '×'), content));
  if (!d.open) d.showModal();
  const f = d.querySelector('input,select,textarea'); if (f) f.focus();
  return d;
}
async function busy(btn, errEl, fn) {
  btn.disabled = true; if (errEl) errEl.textContent = '';
  try { return await fn(); } catch (e) { console.warn(e); if (errEl) errEl.textContent = errText(e); else alert(errText(e)); } finally { btn.disabled = false; }
}

/* ---------- the account button ---------- */
const btn = h('button', { class: 'accbtn out', type: 'button' });
btn.addEventListener('pointerdown', (e) => e.stopPropagation());
btn.addEventListener('click', () => (ACC.token ? accountPanel() : signIn()));
(document.getElementById('map') || document.body).append(btn);
function paintBtn() {
  const u = ACC.user;
  btn.className = 'accbtn' + (ACC.token ? '' : ' out');
  if (!ACC.token) { btn.replaceChildren('Sign in'); btn.setAttribute('aria-label', 'Sign in or create an account'); return; }
  const pic = u && u.persona ? h('img', { src: head(u.persona), alt: '' }) : h('span', { class: 'ini', 'aria-hidden': 'true' }, ((u && (u.orgName || u.name)) || '•').trim()[0].toUpperCase());
  btn.replaceChildren(pic, h('span', { class: 'nm' }, u ? (u.role === 'organizer' ? u.orgName || u.name : u.name) || 'Account' : 'Account'));
  btn.setAttribute('aria-label', 'Your account');
}

/* ---------- session ---------- */
function setToken(t) {
  ACC.token = t;
  if (t) localStorage.setItem('waka.token', t); else localStorage.removeItem('waka.token');
}
async function refresh() {
  if (ACC.token) {
    try { ACC.user = await ACC.q('auth:me', tok()); } catch (e) { console.warn(e); }
    if (!ACC.user) setToken(null);
  } else ACC.user = null;
  paintBtn();
  await loadEvents();
  if (window.WAKA) WAKA.rerender();
  if (ACC.token && ACC.user && (!ACC.user.role || !ACC.user.name)) profileStep(true);
}
async function loadEvents() {
  if (!window.WAKA) return;
  try {
    const list = ACC.token ? await ACC.q('events:memberList', tok()) : null;
    WAKA.setRemote(list || (await ACC.q('events:publicList')), !!list);
  } catch (e) { console.warn('Could not load organiser events', e); }
}

/* ---------- sign-in: phone → WhatsApp code → profile ---------- */
let pendingPhone = '';
function signIn(reason) {
  const phone = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '076 123 456 or +232 76 123 456', value: pendingPhone, required: true });
  const err = h('div', { class: 'err', role: 'alert' });
  const go = h('button', { class: 'go', type: 'submit' }, 'Send code on WhatsApp');
  const form = h('form', {}, h('h2', {}, reason || 'Sign in to WakaWaka SL'),
    h('p', { class: 'hint' }, 'No password needed. We send a 6-digit code to your WhatsApp. New here? This creates your account.'),
    h('label', {}, 'Your WhatsApp number'), phone, err, go);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(go, err, async () => { const r = await ACC.a('auth:requestCode', { phone: phone.value }); pendingPhone = phone.value; codeStep(r.phone); });
  });
  show(form);
}
function codeStep(intl) {
  const code = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', pattern: '\\d{6}', placeholder: '6-digit code', required: true });
  const err = h('div', { class: 'err', role: 'alert' });
  const go = h('button', { class: 'go', type: 'submit' }, 'Sign in');
  const resend = h('button', { class: 'ghost', type: 'button', onclick: () => busy(resend, err, async () => { await ACC.a('auth:requestCode', { phone: pendingPhone }); err.textContent = ''; ok.textContent = 'New code sent.'; }) }, 'Send a new code');
  const ok = h('div', { class: 'ok' });
  const form = h('form', {}, h('h2', {}, 'Check WhatsApp'),
    h('p', { class: 'hint' }, 'We sent a code to +' + intl + '. It expires in 10 minutes.'),
    h('label', {}, 'Code'), code, err, ok, go,
    h('div', { class: 'acts' }, resend, h('button', { class: 'ghost', type: 'button', onclick: () => signIn() }, 'Change number')));
  code.addEventListener('input', () => { if (/^\d{6}$/.test(code.value)) form.requestSubmit(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(go, err, async () => {
      const r = await ACC.a('auth:verifyCode', { phone: pendingPhone, code: code.value });
      setToken(r.token);
      ACC.user = await ACC.q('auth:me', tok()); paintBtn();
      if (r.needsProfile) profileStep(true); else { dlg && dlg.close(); refresh(); }
    });
  });
  show(form);
}
function personaGrid(sel, onPick) {
  // 1. a dropdown of the 14 persona names; 2. for personas with a female and a male avatar, pick one;
  // 3. the chosen avatar's title card and short description
  const avOf = (pid, x) => (x ? pid + '-' + x : pid);
  const cur = PERSONAS.find(([pid, , , vs]) => vs.some((x) => avOf(pid, x) === sel));
  const select = h('select', { 'aria-label': 'Persona' }, h('option', { value: '', selected: !cur, disabled: true }, 'Choose your persona…'),
    PERSONAS.map(([pid, name]) => h('option', { value: pid, selected: cur && cur[0] === pid }, name)));
  const gender = h('div', { class: 'gender', role: 'radiogroup', 'aria-label': 'Choose your avatar' });
  const card = h('img', { alt: '' }), life = h('p', { class: 'life' });
  const preview = h('div', { class: 'card3d', 'aria-live': 'polite' }, card, life);
  const showCard = (id) => { const a = AVATARS.find((x) => x[0] === id); preview.hidden = !a; if (!a) return;
    card.src = 'avatars/cards/' + id + '.webp'; card.alt = a[1] + ' avatar'; life.textContent = a[2]; };
  const choose = (id) => { showCard(id); onPick(id); };
  function persona(pid, keep) {
    const P = PERSONAS.find((x) => x[0] === pid); gender.replaceChildren(); gender.hidden = true;
    if (!P) { showCard(null); return; }
    const vs = P[3];
    if (vs.length === 1) { choose(avOf(pid, vs[0])); return; }      // one avatar: chosen automatically
    gender.hidden = false;
    const chosen = keep && vs.map((x) => avOf(pid, x)).includes(keep) ? keep : null;
    vs.forEach((x) => { const id = avOf(pid, x);
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === chosen), 'aria-pressed': String(id === chosen) },
        h('img', { src: 'avatars/thumbs/' + id + '.webp', alt: '' }), h('b', {}, x === 'female' ? 'Female' : 'Male'));
      b.addEventListener('click', () => { gender.querySelectorAll('button').forEach((y) => { y.setAttribute('aria-checked', String(y === b)); y.setAttribute('aria-pressed', String(y === b)); }); choose(id); });
      gender.append(b); });
    if (chosen) choose(chosen); else { showCard(null); onPick(null); }
  }
  select.addEventListener('change', () => persona(select.value));
  if (cur) persona(cur[0], sel); else { gender.hidden = true; showCard(null); }
  return h('div', {}, select, gender, preview);
}
function personaView(id) {
  // read-only: the current avatar's title card and description
  const a = AVATARS.find((x) => x[0] === id);
  return a ? h('div', { class: 'card3d' }, h('img', { src: 'avatars/cards/' + id + '.webp', alt: a[1] + ' avatar' }), h('p', { class: 'life' }, a[2])) : null;
}
function profileStep(first) {
  const u = ACC.user || {};
  let role = u.role || null, persona = u.persona || null;
  const name = h('input', { type: 'text', autocomplete: 'name', maxlength: '60', value: u.name || '', required: true });
  const org = h('input', { type: 'text', maxlength: '80', value: u.orgName || '', placeholder: 'e.g. Rotate Entertainment' });
  const err = h('div', { class: 'err', role: 'alert' });
  const go = h('button', { class: 'go', type: 'submit' }, first ? 'Start exploring' : 'Save');
  const orgBox = h('div', {}, h('label', {}, 'Brand or company name'), org,
    h('p', { class: 'hint' }, 'You can submit events straight away. Each event goes live on the map once the WakaWaka team approves it.'));
  const locked = u.personaNextChange && Date.now() < u.personaNextChange;
  const nextTxt = locked ? new Date(u.personaNextChange).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const days = u.personaCooldownDays || 30;
  const persBox = locked
    ? h('div', {}, h('label', {}, 'Your persona'), personaView(persona), h('p', { class: 'hint' }, 'You can change your persona once every ' + days + ' days. Your next change is on ' + nextTxt + '.'))
    : h('div', {}, h('label', {}, 'Your persona ', h('small', {}, '(you can change it once every ' + days + ' days)')), personaGrid(persona, (id) => { persona = id; }));
  const sync = () => { orgBox.hidden = role !== 'organizer'; persBox.hidden = role !== 'visitor'; };
  const typeBtn = (r, t, s) => { const b = h('button', { type: 'button', 'aria-pressed': String(role === r) }, h('b', {}, t), h('span', {}, s));
    b.addEventListener('click', () => { role = r; types.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); sync(); }); return b; };
  const types = h('div', { class: 'types' }, typeBtn('visitor', 'Visitor', 'Find events and things to do'), typeBtn('organizer', 'Event organiser', 'Put your events on the map'));
  const form = h('form', {}, h('h2', {}, first ? 'Welcome! Set up your account' : 'Edit profile'),
    h('label', {}, 'Your name'), name,
    u.role ? null : h('div', {}, h('label', {}, 'I am a…'), types),
    persBox, orgBox, err, go);
  sync();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!role) { err.textContent = 'Choose Visitor or Event organiser.'; return; }
    if (role === 'visitor' && !persona) { err.textContent = 'Choose your persona and avatar.'; return; }
    busy(go, err, async () => {
      ACC.user = await ACC.m('auth:saveProfile', { token: ACC.token, name: name.value, role: u.role ? undefined : role, persona: role === 'visitor' ? persona : undefined, orgName: role === 'organizer' ? org.value : undefined });
      paintBtn(); first ? (dlg.close(), refresh()) : accountPanel();
    });
  });
  show(form, true);
}

/* ---------- account panel ---------- */
const fmtDate = (d, e) => { const f = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); return e && e !== d ? f(d) + ' – ' + f(e) : f(d); };
const placeName = (id) => { const p = window.WAKA && WAKA.places().find((q) => q.id === id); return p ? p.name : id; };
async function accountPanel() {
  const u = ACC.user;
  if (!u) return signIn();
  const roleTxt = { visitor: 'Visitor', organizer: 'Event organiser', admin: 'Admin' }[u.role] || '';
  const pers = AVATARS.find((p) => p[0] === u.persona);
  const out = h('button', { class: 'ghost', type: 'button', onclick: async () => { try { await ACC.m('auth:signOut', tok()); } catch (e) { /* signed out locally anyway */ } setToken(null); dlg.close(); refresh(); } }, 'Sign out');
  const box = h('div', {},
    h('div', { class: 'me' }, pers ? h('img', { src: 'avatars/full/' + pers[0] + '.webp', alt: pers[1], style: 'width:96px;height:128px;border-radius:12px;object-fit:cover' }) : null,
      h('div', {}, h('h2', {}, u.role === 'organizer' ? u.orgName || u.name : u.name), h('div', {}, roleTxt + (pers ? ' · ' + pers[1] : '') + (u.role === 'organizer' ? ' · ' + u.name : '')), h('small', {}, '+' + u.phone))),
    h('div', { class: 'acts' }, h('button', { class: 'ghost', type: 'button', onclick: () => profileStep(false) }, 'Edit profile'),
      u.role === 'admin' ? h('a', { class: 'ghost', href: 'admin.html' }, 'Open admin dashboard') : null, out));
  const soon = h('p', { class: 'soon' }, 'More features ', h('button', { type: 'button', class: 'soonbtn', 'aria-disabled': 'true' }, 'Coming Soon'));
  if (u.role === 'organizer' || u.role === 'admin') {
    const list = h('ul', { class: 'evl' }, h('li', {}, 'Loading…'));
    box.append(h('h3', {}, 'My events'), h('button', { class: 'go', type: 'button', onclick: () => eventForm() }, '+ Submit an event'), list);
    show(box, true);
    try {
      const evs = await ACC.q('events:mine', tok());
      list.replaceChildren(...(evs.length ? evs.map(evRow) : [h('li', {}, 'No events yet. Submit your first one!')]));
    } catch (e) { list.replaceChildren(h('li', { class: 'err' }, errText(e))); }
    box.append(soon);
  } else { box.append(soon); show(box, true); }
}
function evRow(e) {
  return h('li', {}, e.flyerUrl ? h('img', { src: e.flyerUrl, alt: '' }) : null,
    h('div', { class: 't' }, h('b', {}, e.name), h('small', {}, fmtDate(e.date, e.endDate) + (e.time ? ' · ' + e.time : '') + ' · ' + (e.placeId ? placeName(e.placeId) : e.venueName || '')),
      h('span', { class: 'tag st-' + e.status }, { pending: 'Waiting for approval', approved: 'Live on the map', rejected: 'Not approved', withdrawn: 'Withdrawn' }[e.status]),
      e.reviewNote ? h('div', { class: 'note' }, 'Note from the WakaWaka team: ' + e.reviewNote) : null,
      e.status !== 'withdrawn' ? h('div', { class: 'acts' },
        h('button', { class: 'ghost', type: 'button', onclick: () => eventForm(e) }, 'Edit'),
        h('button', { class: 'ghost', type: 'button', onclick: async () => { if (!confirm('Withdraw "' + e.name + '"? It will come off the map.')) return; try { await ACC.m('events:withdraw', { token: ACC.token, id: e.id }); refresh(); accountPanel(); } catch (x) { alert(errText(x)); } } }, 'Withdraw')) : null));
}

/* ---------- organiser: submit or edit an event ---------- */
async function shrink(file) {
  // Flyers are resized in the browser to at most 1400 px wide (JPEG) before upload.
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1400 / img.width), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}
function eventForm(ev) {
  ev = ev || {};
  const places = (window.WAKA ? WAKA.places() : []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const f = {
    name: h('input', { type: 'text', maxlength: '120', required: true, value: ev.name || '' }),
    date: h('input', { type: 'date', required: true, value: ev.date || '' }),
    endDate: h('input', { type: 'date', value: ev.endDate || '' }),
    time: h('input', { type: 'text', maxlength: '40', placeholder: 'e.g. 8 PM or 4–10 PM', value: ev.time || '' }),
    category: h('select', {}, CATS.map(([k, t]) => h('option', { value: k, selected: ev.category === k }, t))),
    placeId: h('select', {}, h('option', { value: '' }, 'Not on the map – I\'ll type the venue'), places.map((p) => h('option', { value: p.id, selected: ev.placeId === p.id }, p.name))),
    venueName: h('input', { type: 'text', maxlength: '120', placeholder: 'Venue name and area', value: ev.venueName || '' }),
    price: h('input', { type: 'text', maxlength: '120', placeholder: 'e.g. Le 200 / Free / Table Le 5,000', value: ev.price || '' }),
    description: h('textarea', { maxlength: '2000', required: true }, ev.description || ''),
    url: h('input', { type: 'url', maxlength: '300', placeholder: 'https:// tickets or Instagram post', value: ev.url || '' }),
  };
  const flyerIn = h('input', { type: 'file', accept: 'image/*' });
  const venueBox = h('div', {}, h('label', {}, 'Venue name ', h('small', {}, '(the WakaWaka team will add the pin)')), f.venueName);
  const syncVenue = () => { venueBox.hidden = !!f.placeId.value; };
  f.placeId.addEventListener('change', syncVenue); syncVenue();
  const err = h('div', { class: 'err', role: 'alert' });
  const go = h('button', { class: 'go', type: 'submit' }, ev.id ? 'Save and send for approval' : 'Send for approval');
  const form = h('form', {}, h('h2', {}, ev.id ? 'Edit event' : 'Submit an event'),
    h('p', { class: 'hint' }, 'The WakaWaka team checks every event before it goes on the map.' + (ev.status === 'approved' ? ' Editing a live event sends it back for approval.' : '')),
    h('label', {}, 'Event name'), f.name,
    h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Date'), f.date), h('div', {}, h('label', {}, 'End date ', h('small', {}, '(optional)')), f.endDate)),
    h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Time'), f.time), h('div', {}, h('label', {}, 'Category'), f.category)),
    h('label', {}, 'Venue on the map'), f.placeId, venueBox,
    h('label', {}, 'Tickets / price'), f.price,
    h('label', {}, 'Description'), f.description,
    h('label', {}, 'Link ', h('small', {}, '(optional)')), f.url,
    h('label', {}, 'Flyer ', h('small', {}, ev.flyerUrl ? '(leave empty to keep the current one)' : '(image)')), flyerIn,
    err, go, h('button', { class: 'ghost', type: 'button', onclick: () => accountPanel() }, '← Back to my events'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(go, err, async () => {
      const opt = (x) => x.value.trim() || undefined;
      const args = { token: ACC.token, name: f.name.value, date: f.date.value, endDate: opt(f.endDate), time: opt(f.time), category: f.category.value,
        placeId: opt(f.placeId), venueName: f.placeId.value ? undefined : opt(f.venueName), price: opt(f.price), description: f.description.value, url: opt(f.url) };
      if (flyerIn.files[0]) {
        go.textContent = 'Uploading flyer…';
        const up = await ACC.m('events:flyerUploadUrl', tok());
        const res = await fetch(up, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: await shrink(flyerIn.files[0]) });
        if (!res.ok) throw new Error('The flyer upload failed. Try again.');
        args.flyer = (await res.json()).storageId;
      } else if (ev.flyerId) args.flyer = ev.flyerId;
      if (ev.id) await ACC.m('events:update', { ...args, id: ev.id }); else await ACC.m('events:submit', args);
      accountPanel();
    }).finally(() => { go.textContent = ev.id ? 'Save and send for approval' : 'Send for approval'; });
  });
  show(form, true);
}

/* ---------- hooks for the map ---------- */
ACC.lockCta = (what) => {
  const b = h('button', { class: 'lockcta', type: 'button', onclick: () => signIn('Sign in to see event details') },
    h('i', { 'aria-hidden': 'true' }, '🔒'), h('div', {}, h('b', {}, 'Sign in to see ' + (what || 'times, prices and flyers')), h('span', {}, 'Free, with your WhatsApp number. No password.')));
  return b;
};
ACC.signIn = signIn;
ACC.refresh = refresh;
paintBtn();
refresh();
})();
