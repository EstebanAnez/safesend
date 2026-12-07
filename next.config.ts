import type { NextConfig } from 'next';

/**
 * Baseline security headers for the public demo. A Content-Security-Policy is
 * deliberately not set yet: Next's inline bootstrap scripts need nonces, which
 * means dynamic rendering. Tracked as a follow-up for live mode.
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /**
   * The wallet SDK (@base-org/account) runs only in the browser: the verify page
   * loads it with ssr: false. Its Node entry pulls in @coinbase/cdp-sdk and that
   * package's optional @x402 peers, which we don't use. So the server build
   * treats the SDK as an empty module; the browser build is unchanged.
   */
  webpack(config, { isServer }) {
    if (isServer) {
      config.resolve.alias = { ...config.resolve.alias, '@base-org/account': false };
    }
    // `wagmi/connectors` also references connectors we don't use (MetaMask, Safe,
    // WalletConnect, Tempo). Their optional peers aren't installed; silence exactly
    // those, so any other missing module still shows up.
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      {
        module: /node_modules[\\/](wagmi|viem)[\\/]/,
        message:
          /Can't resolve '(@metamask\/connect-evm|@safe-global\/safe-apps-sdk|@safe-global\/safe-apps-provider|@walletconnect\/ethereum-provider|accounts|mppx\/client)'/,
      },
    ];
    return config;
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
