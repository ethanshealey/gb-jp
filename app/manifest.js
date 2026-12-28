// Lets a phone add the app to its home screen, where it opens without the browser's bars.
export default function manifest() {
  return {
    name: 'gb-jp', short_name: 'gb-jp', description: 'Learn Japanese by playing Japanese games',
    start_url: '/', display: 'standalone', background_color: '#3a2466', theme_color: '#3a2466',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
