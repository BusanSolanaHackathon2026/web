import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 서버에서만 쓰는 Solana 클라이언트는 번들하지 않고 node_modules에서 그대로 불러온다
  serverExternalPackages: ["@coral-xyz/anchor", "@solana/web3.js", "@solana/spl-token"],
};

export default nextConfig;
