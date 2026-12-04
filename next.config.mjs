/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    // the analyzer used to live under /trader; old links keep working
    return [{ source: '/trader', destination: '/', permanent: false }]
  },
}

export default nextConfig
