/**
 * Compiles and runs examples away from the page, so that an endless loop does
 * not freeze it, and because browsers do not let the main thread wait on an
 * atomic.
 */

import { loadCompiler } from '../wat/compiler.ts';
import { runExample, type RunRequest } from '../wat/run.ts';

async function load() {
  const response = await fetch(new URL('wat-compiler.wasm', self.location.href));
  if (!response.ok) throw new Error(`The WAT compiler did not load (HTTP ${response.status}).`);
  return loadCompiler(await response.arrayBuffer());
}

const compiler = load();
// The page is told when the compiler is ready so that the time limit for an
// example does not include the download.
compiler.then(
  () => self.postMessage({ type: 'ready' }),
  (error: unknown) => self.postMessage({ type: 'failed', message: String(error) }),
);

self.addEventListener('message', async (event: MessageEvent<{ id: number; request: RunRequest }>) => {
  const compile = await compiler;
  const { id, request } = event.data;
  self.postMessage({ type: 'result', id, result: await runExample(compile, request) });
});
