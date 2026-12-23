import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const rankingVersion = createHash("sha256");
for (const file of [
  "../pressure.ts", "account.mjs", "cash.mjs", "g13.mjs", "g15.mjs", "ranking.worker.ts", "regimes.mjs",
  "rules.mjs", "score.mjs", "selection.mjs", "snapshot.mjs", "term.mjs",
]) rankingVersion.update(readFileSync(new URL("./app/strategy/" + file, import.meta.url)));

const backend = process.env.BTC_DEV_BACKEND;
export default {
  env: { NEXT_PUBLIC_RANKING_VERSION: rankingVersion.digest("hex") },
  ...(backend
    ? {
        agentRules: false,
        experimental: { agentUpgrade: false },
        async rewrites() {
          return [
            ...["data", "js", "research", "css", "api/coinbase", "api/joint"].map((prefix) => ({
              source: "/" + prefix + "/:path*",
              destination: backend + "/" + prefix + "/:path*",
              basePath: false,
            })),
            { source: "/", destination: backend + "/", basePath: false },
          ];
        },
      }
    : { output: "export" }),
  basePath: "/v2",
  trailingSlash: true,
  devIndicators: false,
};
