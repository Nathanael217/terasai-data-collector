# terasai-data-collector

Reads public data sources and posts them to terasai.id:

- `deribit.mjs`: BTC option open interest from the Deribit public API (hourly)
- `fred.mjs`: seven macro series from FRED, Federal Reserve Bank of St. Louis (twice a day)
- `fed.mjs`: six of those series from their publishers, the Federal Reserve Board and the New York Fed, compared with FRED
- `probe.mjs`: checks that terasai.id, its API and its public journal answer (hourly, with the Deribit run)

The receiver needs a key, kept only as the repository secret `INGEST_SECRET`. No key, account data or model code is stored here.

Reverse repo data: © Federal Reserve Bank of New York. Content from the New York Fed subject to the Terms of Use at newyorkfed.org.
