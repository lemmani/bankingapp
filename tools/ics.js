// Write cal/<slug>.ics for every event in index.html, so phones can add an event (with reminders) to their calendar.
// iPhone Safari opens a served .ics file in an "Add to Calendar" sheet; Android opens it in Google Calendar or the
// phone's own calendar app. Run again whenever EVENTS change:  node tools/ics.js
// Freetown is on GMT all year (no daylight saving), so times are written in UTC.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const grab = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)) + end.length);
const PLACES = eval('(' + grab('const PLACES=[', '\n]').replace('const PLACES=', '') + ')');
const EVENTS = eval(grab("const NF=", '\n];') + ';EVENTS');
const SITE = 'https://lemmani.github.io/bankingapp/';

// keep these two in step with calSlug / calTimes in index.html
const calSlug = e => (e.d + '-' + e.n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function calTimes(e) {   // -> {allDay, start:[y,m,d,h,min], end:[...]} ; end of an all-day event is the day after the last day
  const d0 = (e.d).split('-').map(Number), d1 = (e.e || e.d).split('-').map(Number);
  const m = (e.t || '').match(/^(\d{1,2})(?::(\d\d))?\s*(?:[–-]\s*(\d{1,2})(?::(\d\d))?)?\s*(AM|PM)$/i);
  if (!m) { const n = new Date(Date.UTC(d1[0], d1[1] - 1, d1[2] + 1)); return { allDay: true, start: d0, end: [n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate()] }; }
  const h24 = h => (+h % 12) + (m[5].toUpperCase() === 'PM' ? 12 : 0);
  const start = [...d0, h24(m[1]), +(m[2] || 0)];
  const end = m[3] ? [...d1, h24(m[3]), +(m[4] || 0)] : [...d1, start[3], start[4]];   // no end time known: same as start
  return { allDay: false, start, end };
}
const pad = n => String(n).padStart(2, '0');
const icsDate = a => a[0] + pad(a[1]) + pad(a[2]);
const icsTime = a => icsDate(a) + 'T' + pad(a[3]) + pad(a[4]) + '00Z';
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = l => { const out = []; let b = Buffer.from(l); while (b.length > 74) { let k = 74; while ((b[k] & 0xc0) === 0x80) k--; out.push(b.slice(0, k).toString()); b = Buffer.concat([Buffer.from(' '), b.slice(k)]); } out.push(b.toString()); return out.join('\r\n'); };
const venueOf = e => { const ids = typeof e.at === 'string' ? [e.at] : e.at ? [...new Set(Object.values(e.at))] : [];
  return ids.map(id => { const p = PLACES.find(q => q.id === id); return p ? p.name + (p.a && !p.name.includes(p.a) ? ', ' + p.a : '') : ''; }).filter(Boolean).join(' / ') || e.vn || ''; };

const dir = path.join(ROOT, 'cal'); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (f.endsWith('.ics')) fs.unlinkSync(path.join(dir, f));
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const seen = new Set();
for (const e of EVENTS) {
  const slug = calSlug(e); if (seen.has(slug)) throw new Error('duplicate slug ' + slug); seen.add(slug);
  const t = calTimes(e), venue = venueOf(e);
  const desc = [e.pr ? 'Tickets: ' + e.pr : '', venue ? '' : 'Venue: not known yet.', 'Freetown events map: ' + SITE].filter(Boolean).join('\n');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Freetown 3D Map//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:' + slug + '@freetown-map', 'DTSTAMP:' + stamp,
    ...(t.allDay ? ['DTSTART;VALUE=DATE:' + icsDate(t.start), 'DTEND;VALUE=DATE:' + icsDate(t.end)]
                 : ['DTSTART:' + icsTime(t.start), 'DTEND:' + icsTime(t.end)]),
    'SUMMARY:' + esc(e.n), 'LOCATION:' + esc(venue ? venue + ', Freetown, Sierra Leone' : 'Freetown, Sierra Leone'),
    'DESCRIPTION:' + esc(desc), 'URL:' + SITE,
    // reminders: the day before (9 am for all-day events), and 2 hours before a timed event
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.n + ' is tomorrow'), 'TRIGGER:' + (t.allDay ? '-PT15H' : '-P1D'), 'END:VALARM',
    ...(t.allDay ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.n + ' starts in 2 hours'), 'TRIGGER:-PT2H', 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR'];
  fs.writeFileSync(path.join(dir, slug + '.ics'), L.map(fold).join('\r\n') + '\r\n');
}
console.log('wrote', seen.size, 'calendar files to cal/');
