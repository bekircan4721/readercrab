// The first version of the trial site decrypted here. Browsers that still have it get this
// file as its update, which removes it.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.registration.unregister()));
