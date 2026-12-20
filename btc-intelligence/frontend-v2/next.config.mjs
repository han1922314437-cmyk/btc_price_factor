const backend = process.env.BTC_DEV_BACKEND;
export default {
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
