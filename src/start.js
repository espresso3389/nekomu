// Goes in front of the whole page, which it runs once the C++ core is ready.
// `page` is the page as a function, see scripts/bundle.mjs.
import coreBytes from './src/core.wasm';
{
  const hooks = {}, imports = { math: Math, page: { take: (part) => hooks.take(part) } };
  let core;
  try {
    core = new WebAssembly.Instance(new WebAssembly.Module(coreBytes), imports);
  } catch {
    // Some browsers refuse to compile this much while the page waits.
  }
  if (core) page(core.exports, hooks);
  else Promise.resolve().then(() => WebAssembly.instantiate(coreBytes, imports)).then(({ instance }) => page(instance.exports, hooks))
    // Out of the promise, so that the page can say that it does not run here.
    .catch((error) => setTimeout(() => { throw error; }));
}
