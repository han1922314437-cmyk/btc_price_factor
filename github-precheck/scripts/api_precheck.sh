#!/usr/bin/env bash
# Endpoint precheck to run inside GitHub Actions (ubuntu-latest, US-based runners).
# Records HTTP status, a short body sample, and the runner's country.
# Does not use any API key. Writes raw results to precheck-results.txt
# and a summary table to $GITHUB_STEP_SUMMARY when available.

OUT=precheck-results.txt
: > "$OUT"

COUNTRY=$(curl -s --max-time 10 https://ipinfo.io/country || echo "unknown")
echo "runner_country=$COUNTRY" | tee -a "$OUT"
echo "run_utc=$(date -u +%FT%TZ)" | tee -a "$OUT"
echo "" >> "$OUT"

check() {
  local name="$1" url="$2"
  local body_file code sample
  body_file=$(mktemp)
  code=$(curl -s -o "$body_file" -w "%{http_code}" --max-time 20 \
         -H "User-Agent: btc-precheck/1.0" "$url")
  sample=$(head -c 240 "$body_file" | tr '\n' ' ')
  rm -f "$body_file"
  echo "[$name] status=$code url=$url" | tee -a "$OUT"
  echo "  sample: $sample" | tee -a "$OUT"
  if [ -n "$GITHUB_STEP_SUMMARY" ]; then
    echo "| $name | $code | \`$(echo "$sample" | cut -c1-120)\` |" >> "$GITHUB_STEP_SUMMARY"
  fi
}

if [ -n "$GITHUB_STEP_SUMMARY" ]; then
  echo "### API precheck (runner country: $COUNTRY)" >> "$GITHUB_STEP_SUMMARY"
  echo "" >> "$GITHUB_STEP_SUMMARY"
  echo "| endpoint | http | sample |" >> "$GITHUB_STEP_SUMMARY"
  echo "|---|---|---|" >> "$GITHUB_STEP_SUMMARY"
fi

# Futures: funding and open interest
check "okx_funding_current"   "https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP"
check "okx_funding_history"   "https://www.okx.com/api/v5/public/funding-rate-history?instId=BTC-USDT-SWAP&limit=3"
check "okx_oi_current"        "https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=BTC-USDT-SWAP"
check "okx_oi_history_1d"     "https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId=BTC-USDT-SWAP&period=1D&limit=3"
check "deribit_funding_hist"  "https://www.deribit.com/api/v2/public/get_funding_rate_history?instrument_name=BTC-PERPETUAL&start_timestamp=1765670400000&end_timestamp=1765929600000"
check "kraken_tickers"        "https://futures.kraken.com/derivatives/api/v3/tickers"

# Spot CVD inputs
check "okx_taker_spot_1d"     "https://www.okx.com/api/v5/rubik/stat/taker-volume?ccy=BTC&instType=SPOT&period=1D&limit=3"
check "okx_taker_contracts_1d" "https://www.okx.com/api/v5/rubik/stat/taker-volume?ccy=BTC&instType=CONTRACTS&period=1D&limit=3"

# Spot price baseline and controls
check "coinbase_btcusd_daily" "https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400"
check "binance_fapi_ping_ctrl" "https://fapi.binance.com/fapi/v1/ping"
check "binance_spot_klines_ctrl" "https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=2"

echo "done"
