#!/usr/bin/env bash
# Endpoint precheck v2 for GitHub Actions (US-based runners).
# Adds Coinbase Derivatives (US) and Gemini perpetuals checks to the v1 set.
# No API keys. Writes raw results to precheck-results.txt and a summary to
# $GITHUB_STEP_SUMMARY when available.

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
         -H "User-Agent: btc-precheck/2.0" "$url")
  sample=$(head -c 240 "$body_file" | tr '\n' ' ')
  rm -f "$body_file"
  echo "[$name] status=$code url=$url" | tee -a "$OUT"
  echo "  sample: $sample" | tee -a "$OUT"
  if [ -n "$GITHUB_STEP_SUMMARY" ]; then
    echo "| $name | $code | \`$(echo "$sample" | cut -c1-120)\` |" >> "$GITHUB_STEP_SUMMARY"
  fi
}

if [ -n "$GITHUB_STEP_SUMMARY" ]; then
  echo "### API precheck v2 (runner country: $COUNTRY)" >> "$GITHUB_STEP_SUMMARY"
  echo "" >> "$GITHUB_STEP_SUMMARY"
  echo "| endpoint | http | sample |" >> "$GITHUB_STEP_SUMMARY"
  echo "|---|---|---|" >> "$GITHUB_STEP_SUMMARY"
fi

# Previously tested (kept as regression)
check "okx_funding_current"    "https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP"
check "okx_oi_history_1d"      "https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId=BTC-USDT-SWAP&period=1D&limit=3"
check "okx_taker_spot_1d"      "https://www.okx.com/api/v5/rubik/stat/taker-volume?ccy=BTC&instType=SPOT&period=1D&limit=3"
check "deribit_funding_hist"   "https://www.deribit.com/api/v2/public/get_funding_rate_history?instrument_name=BTC-PERPETUAL&start_timestamp=1765670400000&end_timestamp=1765929600000"
check "binance_fapi_ping_ctrl" "https://fapi.binance.com/fapi/v1/ping"

# New: Coinbase Derivatives (US-regulated). Symbol is an example from the docs
# (BIPZ30); a live perpetual-style symbol must be confirmed before reading results.
check "cde_funding_rate_example" "https://api.exchange.fairx.net/rest/funding-rate?symbol=BIPZ30"

# New: Gemini perpetuals (US-based exchange). Returns current and estimated
# funding only; historical series must be accumulated daily.
check "gemini_funding_amount"  "https://api.gemini.com/v1/fundingamount/BTCGUSDPERP"

echo "done"
