// Shared only by the opted-in hosted bundle and the Worker. For an
// independent installation set the exact HTTPS origin and leave oldHome empty.
export const primary = 'https://nekomu.pet';
export const oldHome = 'https://espresso3389.github.io/nekomu/';
// The privacy policy names the operator of the official site only.
export const official = primary === 'https://nekomu.pet';
// The newest Windows package, signed and published by .github/workflows/desktop.yml.
export const installer = 'https://github.com/espresso3389/nekomu/releases/latest/download/nekomu.msix';
const site = new URL(primary);
if (site.protocol !== 'https:' || site.origin !== primary) throw new Error('Invalid server origin');
export const rpID = site.hostname;
export const legacy = oldHome ? new URL(oldHome).origin : '';
if (oldHome && (!oldHome.startsWith('https://') || !oldHome.endsWith('/') || legacy === primary))
  throw new Error('Invalid migration site');
