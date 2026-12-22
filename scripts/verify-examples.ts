/**
 * Compiles and runs the example of every instruction.
 *
 *   npm run verify:examples              check them all
 *   npm run verify:examples -- --print   also list each result
 *
 * Examples for unfinished proposals have to compile. If this version of Node
 * runs them, the result has to match the one recorded from Chrome in
 * `proposal-results.json`; see `scripts/record-proposals.ts`.
 */

import { readFileSync } from 'node:fs';
import { exampleFor } from '../src/examples/index.ts';
import proposals from '../src/examples/proposal-results.json' with { type: 'json' };
import { loadData } from '../src/model/load.ts';
import type { Opcode } from '../src/model/types.ts';
import { loadCompiler } from '../src/wat/compiler.ts';
import { runExample } from '../src/wat/run.ts';

const recorded: Record<string, string | null> = proposals.results;
const wasm = readFileSync(new URL('../compiler/wat-compiler.wasm', import.meta.url));

/** The spelling in WAT of an instruction that the chart names differently. */
function watName(op: Opcode, instruction: string | undefined): string {
  return instruction ?? op.name!.replace(/ (t|null)$/, '');
}

function contains(binary: Uint8Array, bytes: number[]): boolean {
  return binary.some((_, at) => bytes.every((byte, i) => binary[at + i] === byte));
}

async function main(): Promise<void> {
  const compile = await loadCompiler(wasm);
  const print = process.argv.includes('--print');
  const failures: string[] = [];
  let ran = 0;
  let compiled = 0;

  for (const op of loadData().opcodes) {
    if (!op.name || op.prefixFor?.length) continue;
    const fail = (message: string) => failures.push(`${op.id} ${op.name}: ${message}`);

    const example = exampleFor(op);
    if (!example) {
      fail('has no example');
      continue;
    }
    if (!example.source.includes(watName(op, example.instruction))) {
      fail('the example does not contain the instruction');
    }

    const result = await runExample(compile, example);
    if (print) {
      const value = 'value' in result ? result.value : result.message;
      console.log(`${op.id} ${op.name}: ${result.status} ${value}`);
    }
    if (result.status === 'invalid') {
      fail(`does not compile. ${result.message}`);
      continue;
    }

    // This also checks the chart's own encodings against the compiler's. The
    // withdrawn opcodes have examples that use the current instruction.
    const withdrawn = op.status === 'withdrawn';
    if (!withdrawn && !contains(compile(example.source, example.compiler), op.bytes)) {
      fail(`the module does not contain the chart's bytes for it, ${op.bytes.join(' ')}`);
    }

    const isProposal = op.id in recorded;
    if (result.status === 'rejected') {
      if (isProposal) compiled++;
      else fail(`compiles, but does not run. ${result.message}`);
      continue;
    }
    if (result.status === 'failed') {
      if (op.name === 'unreachable') ran++;
      else fail(`does not finish. ${result.message}`);
      continue;
    }
    ran++;
    if (op.name === 'unreachable') fail('does not trap');
    if (isProposal && recorded[op.id] !== null && recorded[op.id] !== result.value) {
      fail(`the result is ${result.value}, but Chrome's was ${recorded[op.id]}`);
    }
  }

  if (failures.length) {
    console.error(`${failures.length} example(s) failed:`);
    failures.forEach((failure) => console.error(`  ${failure}`));
    process.exit(1);
  }
  console.log(`${ran} examples run. ${compiled} more compile, but need a proposal that Node ${process.version} does not enable.`);
}

await main();
