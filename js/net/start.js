// Loads the game with the exact maths switched on, because some shapes (such as the way the asteroid is turned)
// are worked out once while loading, and they have to be the same in every browser.
import { exact } from './determinism.js';
const old = {}; for (const k in exact) { old[k] = Math[k]; Math[k] = exact[k]; }
try { await import('../main.js'); } finally { for (const k in old) Math[k] = old[k]; }
