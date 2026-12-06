// Rebuild everything that is generated from EVENTS in index.html. Run again whenever EVENTS change:  node tools/events.js
//  - cal/<slug>.ics for every event, so phones can add an event (with reminders) to their calendar.
//    iPhone Safari opens a served .ics file in an "Add to Calendar" sheet; Android opens it in Google Calendar or the
//    phone's own calendar app.
//  - the schema.org Event list (JSON-LD) inside index.html, between the SEO:EVENTS markers, for search engines
//  - sitemap.xml (with today's date as lastmod)
// Freetown is on GMT all year (no daylight saving), so times are written in UTC.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const grab = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)) + end.length);
const PLACES = eval('(' + grab('const PLACES=[', '\n]').replace('const PLACES=', '') + ')');
const EVENTS = eval(grab("const NF=", '\n];') + ';EVENTS');
const SITE = 'https://www.wakawakasl.com/';

// keep these two in step with calSlug / calTimes in index.html
const calSlug = e => (e.d + '-' + e.n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function calTimes(e) {   // -> {allDay, start:[y,m,d,h,min], end:[...]} ; end of an all-day event is the day after the last day
  const d0 = (e.d).split('-').map(Number), d1 = (e.e || e.d).split('-').map(Number);
  // '7 PM', '7–9:30 PM', '10 PM–5 AM': an end at or before the start is on the next day
  const m = (e.t || '').match(/^(\d{1,2})(?::(\d\d))?\s*(AM|PM)?\s*(?:[–-]\s*(\d{1,2})(?::(\d\d))?\s*(AM|PM))?$/i), ap1 = m && (m[3] || m[6]);
  if (!ap1) { const n = new Date(Date.UTC(d1[0], d1[1] - 1, d1[2] + 1)); return { allDay: true, start: d0, end: [n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate()] }; }
  const h24 = (h, ap) => (+h % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0);
  const start = [...d0, h24(m[1], ap1), +(m[2] || 0)];
  if (!m[4]) return { allDay: false, start, end: [...d1, start[3], start[4]] };   // no end time known: same as start
  const eh = h24(m[4], m[6]), em = +(m[5] || 0), nx = d1.join() === d0.join() && eh * 60 + em <= start[3] * 60 + start[4];
  const n = new Date(Date.UTC(d1[0], d1[1] - 1, d1[2] + (nx ? 1 : 0)));
  return { allDay: false, start, end: [n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate(), eh, em] };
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

// ---- search engines: schema.org Events (upcoming only) inside index.html, and sitemap.xml
const today = new Date().toISOString().slice(0, 10);
const iso = (t, a) => t.allDay ? a[0] + '-' + pad(a[1]) + '-' + pad(a[2]) : a[0] + '-' + pad(a[1]) + '-' + pad(a[2]) + 'T' + pad(a[3]) + ':' + pad(a[4]) + ':00+00:00';
const ld = EVENTS.filter(e => (e.e || e.d) >= today).map(e => {
  const t = calTimes(e), venue = venueOf(e), last = (e.e || e.d).split('-').map(Number);
  const ev = { '@type': 'Event', name: e.n, startDate: iso(t, t.start),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: venue || 'Freetown', address: { '@type': 'PostalAddress', addressLocality: 'Freetown', addressCountry: 'SL' } },
    image: [].concat(e.img || 'milli-listing').map(n => SITE + 'images/flyers/' + n + '.jpg'), url: SITE };
  if (t.allDay) ev.endDate = iso(t, last); else if (t.end.join() !== t.start.join()) ev.endDate = iso(t, t.end);   // no end time known: leave it out
  if (e.pr) ev.description = 'Tickets: ' + e.pr;
  return ev;
});
const block = '<script type="application/ld+json">\n' + JSON.stringify({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', name: 'WakaWaka SL', alternateName: 'Freetown events map', url: SITE, description: "All of Freetown's events in one place: a 3D map of Freetown, Sierra Leone with every upcoming party, festival, concert and event." },
  ...ld] }).replace(/</g, '\\u003c') + '\n</script>';
const A = '<!--SEO:EVENTS-->', B = '<!--/SEO:EVENTS-->', i = html.indexOf(A), j = html.indexOf(B);
if (i < 0 || j < 0) throw new Error('SEO:EVENTS markers missing in index.html');
fs.writeFileSync(path.join(ROOT, 'index.html'), html.slice(0, i + A.length) + '\n' + block + '\n' + html.slice(j));
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + SITE + '</loc><lastmod>' + today + '</lastmod><changefreq>daily</changefreq></url>\n</urlset>\n');
console.log('wrote', ld.length, 'upcoming events as schema.org JSON-LD, and sitemap.xml');
