import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@dape/core'],
  poweredByHeader: false,
};

export default config;
