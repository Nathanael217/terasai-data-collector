# terasai-data-collector

Reads two public data sources and posts them to terasai.id:

- `deribit.mjs`: BTC option open interest from the Deribit public API (hourly)
- `fred.mjs`: seven macro series from FRED, Federal Reserve Bank of St. Louis (twice a day)

The receiver needs a key, kept only as the repository secret `INGEST_SECRET`. No key, account data or model code is stored here.
