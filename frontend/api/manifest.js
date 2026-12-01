export default function handler(req, res) {
  const rawStart = typeof req.query?.start === 'string' ? req.query.start : '';
  const isSafeClientPath = /^\/(client\/[a-zA-Z0-9_%-]+|checkin)$/.test(rawStart);
  const startUrl = isSafeClientPath ? rawStart : '/checkin';

  const manifest = {
    id: startUrl,
    name: 'The Backyard Muay Thai',
    short_name: 'BKYD',
    description: 'The Backyard Muay Thai Member Portal & Class Booking',
    start_url: startUrl,
    scope: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#0B4550',
    icons: [
      {
        src: '/bkyd-favicon-32.png',
        sizes: '32x32',
        type: 'image/png'
      },
      {
        src: '/bkyd-favicon-64.png',
        sizes: '64x64',
        type: 'image/png'
      },
      {
        src: '/bkyd-apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/bkyd-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any'
      },
      {
        src: '/bkyd-icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable'
      }
    ]
  };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  return res.status(200).send(JSON.stringify(manifest, null, 2));
}
