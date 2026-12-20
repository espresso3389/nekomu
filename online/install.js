import { autoSave } from './client.js';

// Included only in hosted builds. The standalone HTML never contacts the API.
autoSave(detail => dispatchEvent(new CustomEvent('nekomu:backup', { detail })));
