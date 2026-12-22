/**
 * Compiles WAT to a binary module. Used by the browser's worker and by the
 * scripts that check the examples, so both compile every example the same way.
 *
 * There are two compilers. `wat-compiler.wasm` is wasm-tools' parser and
 * validator, built from `compiler/`. It has no half-precision or stringref
 * instructions, so examples for those two proposals use `watr`, which checks
 * the syntax but not the types.
 */

import { compile as watrCompile } from 'watr';

export type CompilerName = 'wasm-tools' | 'watr';

/**
 * Half-precision instructions that watr lacks: the byte of each one's
 * opcode that is different in `i16x8.trunc_sat_f16x8_s`.
 */
const MISSING_FROM_WATR: Record<string, number> = {
  'i16x8.trunc_f16x8_s': 0xcc,
  'i16x8.trunc_f16x8_u': 0xcd,
};

/**
 * To find where a missing instruction goes in the binary, this compiles the
 * source with each of two other instructions in its place. The two binaries
 * differ only in the byte that has to change.
 */
function compileWithWatr(source: string): Uint8Array<ArrayBuffer> {
  const missing = Object.keys(MISSING_FROM_WATR).find((name) => source.includes(name));
  if (!missing) return new Uint8Array(watrCompile(source));
  const binary = compileWithWatr(source.replaceAll(missing, 'i16x8.trunc_sat_f16x8_s'));
  const other = compileWithWatr(source.replaceAll(missing, 'i16x8.trunc_sat_f16x8_u'));
  return binary.map((byte, i) => (byte === other[i] ? byte : MISSING_FROM_WATR[missing]!));
}

interface CompilerExports {
  memory: WebAssembly.Memory;
  alloc(length: number): number;
  compile(): number;
  output_ptr(): number;
  output_len(): number;
}

export type Compile = (source: string, compiler?: CompilerName) => Uint8Array<ArrayBuffer>;

/** `wasm` is the contents of `compiler/wat-compiler.wasm`. Errors are thrown. */
export async function loadCompiler(wasm: BufferSource): Promise<Compile> {
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const compiler = instance.exports as unknown as CompilerExports;

  return (source, name = 'wasm-tools') => {
    if (name === 'watr') return compileWithWatr(source);

    const input = new TextEncoder().encode(source);
    const address = compiler.alloc(input.length);
    new Uint8Array(compiler.memory.buffer, address, input.length).set(input);
    const ok = compiler.compile();
    const output = new Uint8Array(
      compiler.memory.buffer,
      compiler.output_ptr(),
      compiler.output_len(),
    ).slice();
    if (!ok) throw new Error(new TextDecoder().decode(output));
    return output;
  };
}
