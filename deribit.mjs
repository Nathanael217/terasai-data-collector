// Deribit public BTC option summary (no key) -> compact rows.
import {pathToFileURL} from 'node:url';
import {send} from './post.mjs';
const SRC = 'https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=BTC&kind=option';
const NAME = /^BTC-(\d{1,2})([A-Z]{3})(\d{2})-(\d+)-([CP])$/, MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const num = v => v == null || v === '' || !Number.isFinite(+v) ? null : +v, r6 = v => v == null ? null : +v.toPrecision(6);
export function rows(result, now = Date.now()) {
  const near = [], all = []; let S = null;
  for (const x of result || []) {
    const m = NAME.exec(x?.instrument_name || ''), oi = num(x?.open_interest), price = num(x?.estimated_delivery_price);
    if (S == null && price > 0) S = price;
    const mon = m ? MONTHS.indexOf(m[2]) + 1 : 0; if (!mon || !(oi > 0)) continue;
    const day = `20${m[3]}-${String(mon).padStart(2, '0')}-${m[1].padStart(2, '0')}`, left = (Date.parse(day + 'T08:00:00Z') - now) / 864e5, put = m[5] === 'P' ? 1 : 0;
    if (left > 0 && left <= 40) near.push([day, +m[4], put, r6(oi)]);
    const iv = num(x.mark_iv), fwd = num(x.underlying_price);
    if (left > 0 && iv > 0 && fwd > 0) all.push([day, +m[4], put, r6(oi), r6(iv), r6(fwd)]);
  }
  return {S: r6(S), rows: near, all};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let j = null;
  for (let i = 0; i < 3 && !j; i++) {
    try { const r = await fetch(SRC, {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(20000)}); if (r.ok) j = await r.json(); else console.log('Deribit', r.status); }
    catch (e) { console.log('Deribit', e.name); }
    if (!j) await new Promise(f => setTimeout(f, 5000));
  }
  const out = rows(j?.result); console.log(`Deribit: ${j?.result?.length || 0} instruments, ${out.rows.length} near rows, ${out.all.length} chain rows`);
  if (!out.rows.length) { console.error('No rows'); process.exit(1); }
  await send('/api/ingest/deribit-options', out);
}
