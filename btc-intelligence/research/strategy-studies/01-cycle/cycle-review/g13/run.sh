set -eu
cd "$(dirname "$0")"
export R="${1:-/Users/winterhan/Desktop/btc_price_1214/btc-intelligence/frontend-v2}"
mkdir -p lib
cp "$R"/app/strategy/{rules,cash,score,snapshot,account}.mjs "$R"/app/pressure.ts lib/
sed -e 's/: decide(/: (r.order || decide)(/' -e '/if (ms) month++;/a\
    if(i>a && r.apr) cash *= (1+r.apr)**(1/365);
' lib/account.mjs > lib/sim.mjs
node --experimental-strip-types study.mjs
