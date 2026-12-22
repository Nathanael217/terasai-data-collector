// Six macro series straight from their publishers, same ids and units as the FRED copies:
//   Federal Reserve Board release files (public domain): H.4.1, H.10, H.15, H.6
//   New York Fed Markets API: reverse repo. © Federal Reserve Bank of New York. Content from the New York Fed subject to the Terms of Use at newyorkfed.org.
// A release file is downloaded only when it changed (If-Modified-Since); unchanged series come from the cache file.
// While FRED still runs, both are compared here on public data only; the summary goes along with the series.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {send} from './post.mjs';
export const FROM = '2018-01-01';
export const FILES = {h41: {WALCL: 'RESPPMA_N.WW', WTREGEN: 'RESPPLLDT_XAW_N.WW'}, h10: {DTWEXBGS: 'JRXWTFB_N.B'}, h15: {DFII10: 'RIFLGFCY10_XII_N.B'}, h6: {M2SL: 'M2.M'}};
export const IDS = ['WALCL', 'WTREGEN', 'RRPONTSYD', 'DFII10', 'DTWEXBGS', 'M2SL'];
const MIN = {WALCL: 400, WTREGEN: 400, RRPONTSYD: 2000, DFII10: 2000, DTWEXBGS: 2000, M2SL: 90};   // a shorter series means the file changed shape
const wait = ms => new Promise(f => setTimeout(f, ms)), byDay = (a, b) => a[0] < b[0] ? -1 : 1;

// The *_data.xml entry of a release zip.
export function dataXml(b) {
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw Error('not a zip');
  for (let p = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); n--;) {
    const len = b.readUInt16LE(p + 28);
    if (b.toString('latin1', p + 46, p + 46 + len).endsWith('_data.xml')) {
      const o = b.readUInt32LE(p + 42), s = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), raw = b.subarray(s, s + b.readUInt32LE(p + 20));
      return (b.readUInt16LE(p + 10) ? inflateRawSync(raw, {maxOutputLength: 4e8}) : raw).toString('latin1');
    }
    p += 46 + len + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  throw Error('no data file');
}
// Published observations only (status A; ND marks holidays).
export function series(xml, name, id) {
  const a = xml.indexOf(`SERIES_NAME="${name}"`); if (a < 0) throw Error('series missing');
  const rows = [];
  for (const [t] of xml.slice(a, xml.indexOf('</kf:Series>', a)).matchAll(/<(?:\w+:)?Obs\b[^>]*>/g)) {
    const g = k => new RegExp(k + '="([^"]*)"').exec(t)?.[1], d = g('TIME_PERIOD'), v = Number(g('OBS_VALUE'));
    if (g('OBS_STATUS') === 'A' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(v)) rows.push([id === 'M2SL' ? d.slice(0, 8) + '01' : d, v]);
  }
  return rows.filter(r => r[0] >= FROM).sort(byDay);
}
// Overnight reverse repo against Treasuries, every operation of the day added up, $ billion. The API also returns repo operations.
export function reverseRepo(ops) {
  const m = new Map();
  for (const o of ops) if (o.operationType === 'Reverse Repo' && o.term === 'Overnight') {
    const t = (o.details || []).filter(x => x.securityType === 'Treasury' && Number.isFinite(x.amtAccepted));
    if (t.length) m.set(o.operationDate, (m.get(o.operationDate) || 0) + t.reduce((s, x) => s + x.amtAccepted, 0));
  }
  return [...m].map(([d, v]) => [d, Math.round(v / 1e6) / 1e3]).sort(byDay);
}
// {id: {n compared, diff, sample [[day, fed, fred]], last [fed, fred], onlyFed, onlyFred}}
export function compare(fed, fred) {
  const out = {};
  for (const id of IDS) {
    const a = fed[id], f = fred?.[id]; if (!a?.length || !f?.length) continue;
    const A = new Map(a), F = new Map(f), both = a.filter(([d]) => F.has(d)), bad = both.filter(([d, v]) => Math.abs(v - F.get(d)) > 6e-4);
    out[id] = {n: both.length, diff: bad.length, sample: bad.slice(-5).map(([d, v]) => [d, v, F.get(d)]), last: [a.at(-1)[0], f.at(-1)[0]], onlyFed: a.filter(([d]) => !F.has(d)).length, onlyFred: f.filter(([d]) => !A.has(d)).length};
  }
  return out;
}
async function get(url, headers = {}) {
  let last = '';
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, {headers, signal: AbortSignal.timeout(60000)}); if (r.ok || r.status === 304) return r; last = 'HTTP ' + r.status; } catch (e) { last = e.name; }
    await wait(10000);
  }
  throw Error(last);
}
const read = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return {}; } };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cache = read('.cache/fed.json'), out = {mod: cache.mod || {}, series: cache.series || {}}, got = {}, fail = {};
  for (const [r, ids] of Object.entries(FILES)) {
    try {
      const have = Object.keys(ids).every(id => out.series[id]?.length), res = await get(`https://www.federalreserve.gov/releases/${r}/data/FRB_${r}_xml.zip`, have && out.mod[r] ? {'If-Modified-Since': out.mod[r]} : {});
      if (res.status !== 304) {
        const xml = dataXml(Buffer.from(await res.arrayBuffer())), next = {};
        for (const [id, name] of Object.entries(ids)) { next[id] = series(xml, name, id); if (next[id].length < MIN[id]) throw Error(`${id}: only ${next[id].length} rows`); }
        Object.assign(out.series, next); out.mod[r] = res.headers.get('last-modified') || '';
      }
      for (const id of Object.keys(ids)) got[id] = out.series[id];
      console.log(r, res.status === 304 ? 'unchanged' : 'new file', out.mod[r]);
    } catch (e) { for (const id of Object.keys(ids)) fail[id] = String(e.message).slice(0, 80); console.log(`::warning::${r} failed: ${e.message}`); }
    await wait(4000);
  }
  try {
    // Newest 60 days again (late corrections); the whole history only when there is no cache yet.
    const old = out.series.RRPONTSYD || [], today = new Date().toISOString().slice(0, 10), start = old.length >= MIN.RRPONTSYD ? new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10) : FROM, ops = [];
    for (let y = +start.slice(0, 4); y <= +today.slice(0, 4); y += 3) {
      const a = y === +start.slice(0, 4) ? start : `${y}-01-01`, b = `${y + 2}-12-31` < today ? `${y + 2}-12-31` : today;
      ops.push(...(await (await get(`https://markets.newyorkfed.org/api/rp/results/search.json?startDate=${a}&endDate=${b}`)).json()).repo.operations); await wait(1000);
    }
    const rows = [...old.filter(r => r[0] < start), ...reverseRepo(ops)]; if (rows.length < MIN.RRPONTSYD) throw Error(`only ${rows.length} rows`);
    got.RRPONTSYD = out.series.RRPONTSYD = rows; console.log('reverse repo from', start);
  } catch (e) { fail.RRPONTSYD = String(e.message).slice(0, 80); console.log('::warning::reverse repo failed:', e.message); }
  for (const id of IDS) if (got[id]) console.log(`${id}: ${got[id].length} rows, last ${got[id].at(-1)[0]}`);
  if (!Object.keys(got).length) { console.error('No series'); process.exit(1); }
  mkdirSync('.cache', {recursive: true}); writeFileSync('.cache/fed.json', JSON.stringify(out));
  const cmp = compare(got, read(process.env.FRED_FILE || '.cache/fred-now.json'));
  for (const [id, x] of Object.entries(cmp)) console.log(`${id} vs FRED: ${x.n} days, ${x.diff} different, last ${x.last.join(' / ')}`, x.diff ? JSON.stringify(x.sample) : '');
  await send('/api/ingest/fed', {series: got, mod: out.mod, fail, cmp});
}
