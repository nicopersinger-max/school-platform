/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    return [
      {
        source: '/api/v0/:path*',
        destination: `${apiUrl}/api/v0/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
