// Seven public FRED macro series (CSV, no key) -> {series: {ID: [[date, value], ...]}}.
import {mkdirSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {send} from './post.mjs';
export const IDS = ['WALCL', 'WTREGEN', 'RRPONTSYD', 'DFII10', 'DTWEXBGS', 'SP500', 'M2SL'];
export const parse = text => String(text || '').trim().split(/\r?\n/).slice(1).map(l => l.split(',')).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && v !== '' && v !== '.' && Number.isFinite(Number(v))).map(([d, v]) => [d, Number(v)]);
const wait = ms => new Promise(f => setTimeout(f, ms));
async function get(id, pause) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=2018-01-01`, {signal: AbortSignal.timeout(20000)}); if (r.ok) { const x = parse(await r.text()); if (x.length) return x; } console.log(id, r.status); }
    catch (e) { console.log(id, e.name); }
    await wait(pause);
  }
  return null;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const series = {}, take = async (ids, pause) => { for (const id of ids) { const x = await get(id, pause); if (x) { series[id] = x; console.log(`${id}: ${x.length} rows, last ${x.at(-1)[0]}`); } } };
  await take(IDS, 5000);
  // FRED sometimes refuses a few random series per run; one slower pass after a pause.
  const late = IDS.filter(id => !series[id]); if (late.length) { await wait(60000); await take(late, 15000); }
  for (const id of IDS) if (!series[id]) console.log(`::warning::${id} failed`);
  if (!Object.keys(series).length) { console.error('No series'); process.exit(1); }
  mkdirSync('.cache', {recursive: true}); writeFileSync('.cache/fred-now.json', JSON.stringify(series));   // for the comparison in fed.mjs, this run only
  await send('/api/ingest/fred', {series});
}
