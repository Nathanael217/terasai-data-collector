// Hourly check of terasai.id from outside: home page, API and public journal. Sends only pass/fail and the time it took.
import {send} from './post.mjs';
const SITE = 'https://terasai.id', start = Date.now();
async function check(path, valid) {
  try { const r = await fetch(SITE + path, {signal: AbortSignal.timeout(12000), cache: 'no-store'}); return r.ok && !!(await valid(r)); }
  catch { return false; }
}
const [site, api, journal] = await Promise.all([
  check('/', async r => (await r.text()).includes('Terasai')),
  check('/api/health', async r => (await r.json()).ok === true),
  check('/api/public', async r => { const j = await r.json(); return j.openJournal === true && Array.isArray(j.trades); }),
]);
const out = {site, api, journal, ms: Date.now() - start};
console.log(JSON.stringify(out));
await send('/api/ingest/control-probe', out);
