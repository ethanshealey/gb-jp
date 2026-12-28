// The emulator uses threads, which browsers only allow on cross-origin isolated pages.
// Isolation also cuts a page off from Google's sign-in window, so the sign-in page goes without.
const headers = (opener, embedder) => [{ key: 'Cross-Origin-Opener-Policy', value: opener }, { key: 'Cross-Origin-Embedder-Policy', value: embedder }];
export default {
  headers: async () => [
    { source: '/:path*', headers: headers('same-origin', 'require-corp') },
    { source: '/sign-in', headers: headers('same-origin-allow-popups', 'unsafe-none') },
  ],
};
