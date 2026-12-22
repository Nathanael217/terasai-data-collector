// Sends one JSON body to the receiver. The key comes only from the INGEST_SECRET repository secret and is never printed.
const ORIGIN = 'https://terasai.id';
export async function send(path, body) {
  const key = process.env.INGEST_SECRET;
  if (!key) { console.log('::warning::INGEST_SECRET is not set; nothing was sent'); return; }
  let last = '';
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(ORIGIN + path, {method: 'POST', redirect: 'error', headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(30000)});
      if (r.ok) { console.log('Sent:', r.status); return; }
      last = 'HTTP ' + r.status; if (r.status < 500 && r.status !== 429) break;
    } catch (e) { last = e.name; }
    await new Promise(f => setTimeout(f, 5000));
  }
  console.error('Send failed:', last); process.exit(1);
}
