/**
 * Runs the examples in Chrome with its flags for unfinished WebAssembly
 * proposals, and saves the results in `src/examples/proposal-results.json`.
 *
 *   CHROME=/path/to/chrome npm run record:proposals
 *
 * An example is listed there if Chrome rejects it without the flags. The
 * playground shows the saved result when a browser does not support the
 * proposal. Run this again after changing one of those examples, or when a new
 * version of Chrome enables a proposal.
 */

import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { loadData } from '../src/model/load.ts';
import type { RunResult } from '../src/wat/run.ts';

const FLAGS = [
  'wide-arithmetic',
  'wasmfx',
  'custom-descriptors',
  'shared',
  'fp16',
  'stringref',
  'acquire-release',
];
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = join(ROOT, 'src', 'examples', 'proposal-results.json');

async function main(): Promise<void> {
  const chrome = process.env['CHROME'] ?? 'google-chrome';
  const directory = mkdtempSync(join(tmpdir(), 'wasm-ops-'));
  try {
    const opcodes = loadData().opcodes.filter((op) => op.name);
    const bundle = await build({
      stdin: {
        resolveDir: ROOT,
        loader: 'ts',
        contents: `
          import { exampleFor } from './src/examples/index.ts';
          import { loadCompiler } from './src/wat/compiler.ts';
          import { runExample } from './src/wat/run.ts';
          (async () => {
            const wasm = Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0));
            const compile = await loadCompiler(wasm);
            const results = {};
            for (const op of OPCODES) {
              const example = exampleFor(op);
              if (example) results[op.id] = await runExample(compile, example);
            }
            await fetch('/results', { method: 'POST', body: JSON.stringify(results) });
          })();`,
      },
      define: {
        WASM: JSON.stringify(
          readFileSync(join(ROOT, 'compiler', 'wat-compiler.wasm')).toString('base64'),
        ),
        OPCODES: JSON.stringify(opcodes),
      },
      bundle: true,
      write: false,
      format: 'iife',
    });
    const script = bundle.outputFiles[0]!.text.replaceAll('</script', '<\\/script');
    const page = `<!doctype html><meta charset="utf-8"><body><script>${script}</script>`;

    /** Opens the page in Chrome, which sends the results back to this server. */
    const run = async (flags: string[]): Promise<Record<string, RunResult>> => {
      let resolve!: (results: Record<string, RunResult>) => void;
      let reject!: (error: Error) => void;
      const received = new Promise<Record<string, RunResult>>((...settle) => {
        [resolve, reject] = settle;
      });
      const server = createServer(async (request, response) => {
        if (request.method !== 'POST') {
          response.setHeader('content-type', 'text/html');
          response.end(page);
          return;
        }
        let body = '';
        for await (const chunk of request.setEncoding('utf8')) body += chunk;
        response.end();
        resolve(JSON.parse(body));
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const browser = spawn(
        chrome,
        [
          '--headless',
          '--no-sandbox',
          '--no-first-run',
          `--user-data-dir=${join(directory, flags.length ? 'flags' : 'default')}`,
          ...(flags.length ? [`--js-flags=${flags.map((flag) => `--wasm-${flag}`).join(' ')}`] : []),
          `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
        ],
        { stdio: 'ignore' },
      );
      browser.on('error', reject);
      const timer = setTimeout(() => reject(new Error('Chrome sent no results.')), 60_000);
      try {
        return await received;
      } finally {
        clearTimeout(timer);
        const exited = once(browser, 'exit');
        browser.kill();
        await exited;
        server.closeAllConnections();
        server.close();
      }
    };

    const byDefault = await run([]);
    const withFlags = await run(FLAGS);
    const results: Record<string, string | null> = {};
    for (const op of opcodes) {
      if (byDefault[op.id]?.status !== 'rejected') continue;
      const result = withFlags[op.id]!;
      const value = result.status === 'done' ? result.value : null;
      results[op.id] = value;
      if (value === null) {
        console.log(`${op.id} ${op.name}: no result. ${'message' in result ? result.message : ''}`);
      }
    }
    const browser = execFileSync(chrome, ['--version'], { encoding: 'utf8' }).trim();
    writeFileSync(OUTPUT, `${JSON.stringify({ browser, results }, null, 2)}\n`);
    console.log(`Saved ${Object.keys(results).length} results from ${browser}.`);
  } finally {
    rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  }
}

await main();
