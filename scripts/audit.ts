/**
 * Audits the opcode data against an external reference list.
 *
 *   npm run audit
 *
 * The data in data/ was inherited from a page last revised around 2022, and a
 * good deal has been standardised or renamed since. This compares it against a
 * vendored snapshot of wabt's opcode table (see reference/README.md) and
 * reports three kinds of disagreement:
 *
 *   missing   the reference has an instruction at a slot we leave blank
 *   extra     we name an instruction the reference does not have
 *   renamed   both have the slot, with different names
 *
 * It is a report, not a gate: the reference is a toolkit's view, not the
 * specification's, and it carries proposals at whatever stage wabt implements
 * them. Every difference needs a judgement, so nothing here edits data/.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadData } from '../src/model/load.ts';
import { HISTORICAL, opcodeId } from '../src/model/types.ts';
import type { Opcode } from '../src/model/types.ts';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const REFERENCE = join(ROOT, 'reference', 'wabt-opcode.def');

interface RefOpcode {
  prefix: string;
  code: number;
  name: string;
  /** `[params] → [results]`, where the reference gives concrete types for both. */
  stack?: string;
}

/** wabt's type column names, in ours. */
const TYPES: Record<string, string> = {
  I32: 'i32',
  I64: 'i64',
  F32: 'f32',
  F64: 'f64',
  V128: 'v128',
};

/**
 * Parses wabt's opcode.def. Each entry is a C macro call whose last useful
 * fields are the prefix byte, the opcode, an enum name and the text-format
 * name:
 *
 *   WABT_OPCODE(I32, ___, I32, ___, ___, 4, 0xfe, 0x10, I32AtomicLoad, "i32.atomic.load", "")
 */
function parseReference(source: string): RefOpcode[] {
  const out: RefOpcode[] = [];
  // The five leading columns are the result types and the parameter types, in
  // that order — `___` where there is none. They used to be skipped over; they
  // are the only machine-readable stack signature in the repository.
  const line =
    /WABT_OPCODE\s*\(\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,\s*\w+\s*,\s*(0x[0-9a-f]+|0)\s*,\s*(0x[0-9a-f]+)\s*,\s*(\w+)\s*,\s*"([^"]*)"/gi;

  let match: RegExpExecArray | null;
  while ((match = line.exec(source)) !== null) {
    const [tr, tr2, t1, t2, t3] = [match[1]!, match[2]!, match[3]!, match[4]!, match[5]!];
    const prefixValue = parseInt(match[6]!, 16);
    const enumName = match[8]!;
    const name = match[9]!;
    // wabt lists a handful of internal pseudo-opcodes with no text name.
    if (!name) continue;
    // wabt's interpreter has its own opcodes — alloca, br_unless, drop_keep —
    // occupying 0xE0 upwards. They are an implementation detail of that
    // interpreter and are not WebAssembly instructions.
    if (enumName.startsWith('Interp')) continue;

    // `t1 t2 t3` are bottom of stack to top, which is the order a signature is
    // written in. Checked against the 153 concrete signatures the chart already
    // had: all 153 agree.
    const params = [t1, t2, t3].filter((t) => t !== '___').map((t) => TYPES[t] ?? t);
    const results = [tr, tr2].filter((t) => t !== '___').map((t) => TYPES[t] ?? t);
    // `Any` marks an operand whose type comes from an immediate, such as the
    // value table.set stores. That is not a concrete signature, so it is not
    // recorded, the same as a signature of ours that names a type variable.
    const concrete = ![...params, ...results].includes('Any');

    out.push({
      prefix: prefixValue === 0 ? '' : prefixValue.toString(16).toUpperCase(),
      code: parseInt(match[7]!, 16),
      name,
      ...(concrete && (params.length || results.length)
        ? { stack: `[${params.join(' ')}] → [${results.join(' ')}]` }
        : {}),
    });
  }
  return out;
}

/**
 * Tables a reference covers, keyed by prefix. 0xFB is included because the
 * GC encoding is supplied separately; the string instructions share that
 * prefix from 0x80 up and are checked by neither, so they are excluded below.
 */
const COVERED = new Set(['', 'FB', 'FC', 'FD', 'FE']);

/**
 * Differences that have been looked at and are correct as they stand. Keeping
 * them here rather than deleting the check means a clean run says "nothing
 * unexplained", which is the only kind of clean run worth having.
 */
const ACCEPTED: Record<string, string> = {
  '0xD3':
    'ref.eq is a GC instruction and wabt implements no GC, so it is absent from ' +
    'that list. The specification puts it here.',
  '0x1C':
    'The typed select. The specification writes it `select t*`, wabt calls both ' +
    'forms `select` and distinguishes them by whether types follow.',
};

/**
 * Signature differences that have been looked at, kept separate from the name
 * ones above so a reason can never be borrowed by the wrong check.
 *
 * wabt's table has three parameter columns, so a four-operand instruction
 * cannot be written in it at all. The chart had inherited the truncated form.
 */
const ACCEPTED_STACK: Record<string, string> = {
  '0xFC.19':
    'i64.add128 takes two 128-bit values, so four i64 operands. wabt has three ' +
    'parameter columns and shows three; the wide-arithmetic proposal defines four.',
  '0xFC.20':
    'i64.sub128 takes two 128-bit values, so four i64 operands. wabt has three ' +
    'parameter columns and shows three; the wide-arithmetic proposal defines four.',
};

/**
 * Proposals the reference does not carry, so their instructions are expected to
 * be absent from it. Accepting by proposal rather than by opcode means adding
 * an instruction to one of these does not also mean adding a line here.
 */
const ACCEPTED_PROPOSALS: Record<string, string> = {
  'stack-switching': 'phase 3; wabt uses 0xE0+ for its own interpreter opcodes',
  'half-precision': 'phase 2; not implemented by wabt',
  'relaxed-atomics': 'phase 2; not implemented by wabt',
  'shared-everything-threads': 'phase 1; not implemented by wabt',
  'custom-descriptors': 'phase 3; not implemented by wabt',
  'opcode-prefix': 'table markers shown by the chart; not instructions',
};

/** The GC list is authored from the proposal, since wabt carries no 0xFB. */
function loadGcReference(): RefOpcode[] {
  const file = JSON.parse(readFileSync(join(ROOT, 'reference', 'gc-opcodes.json'), 'utf8')) as {
    prefix: string;
    opcodes: { code: number; name: string }[];
  };
  return file.opcodes.map((entry) => ({ prefix: file.prefix, ...entry }));
}

function main(): void {
  const data = loadData();
  const reference = [...parseReference(readFileSync(REFERENCE, 'utf8')), ...loadGcReference()];

  const refById = new Map<string, RefOpcode>();
  for (const entry of reference) {
    refById.set(opcodeId(entry.prefix, entry.code), entry);
  }

  const ours = new Map<string, Opcode>();
  for (const op of data.opcodes) ours.set(op.id, op);

  let historical = 0;
  const acceptedBy = new Map<string, number>();
  const missing: string[] = [];
  const extra: string[] = [];
  const renamed: string[] = [];
  const mistyped: string[] = [];

  // Ours -> reference.
  // The string instructions also live under 0xFB, from 0x80 up, and no
  // reference here covers them. Excluded by proposal rather than by table,
  // since they share a table with the GC encodings that are checked.
  const checked = (op: Opcode) => COVERED.has(op.prefix) && op.proposal !== 'stringref';

  for (const op of data.opcodes) {
    if (!checked(op)) continue;
    // The prefix-byte cells are navigation, not instructions.
    if (op.linkTo) continue;

    // Legacy and withdrawn encodings are recorded precisely because current
    // references no longer carry them; their absence is the expected result,
    // not a finding.
    if (HISTORICAL.includes(op.status)) {
      historical++;
      continue;
    }

    const ref = refById.get(op.id);
    const mismatched = op.name && (!ref || ref.name !== op.name);
    const reason =
      ACCEPTED[op.id] ??
      (op.proposal && ACCEPTED_PROPOSALS[op.proposal]
        ? `${op.proposal} — ${ACCEPTED_PROPOSALS[op.proposal]}`
        : undefined);
    if (mismatched && reason) {
      acceptedBy.set(reason, (acceptedBy.get(reason) ?? 0) + 1);
    } else if (op.name && !ref) {
      extra.push(`${op.id.padEnd(11)} ${op.name}  (${op.status})`);
    } else if (op.name && ref && ref.name !== op.name) {
      renamed.push(`${op.id.padEnd(11)} ours: ${op.name.padEnd(32)} ref: ${ref.name}`);
    }

    // Stack signatures, where both sides have one and ours names no type
    // variable. A signature containing `<i>` is polymorphic or depends on an
    // immediate's type index, which the reference has no column for and writes
    // as blank — comparing those would report a difference on every one.
    if (op.name && ref?.stack && op.stack && !op.stack.html.includes('<')) {
      if (op.stack.html !== ref.stack) {
        const accepted = ACCEPTED_STACK[op.id];
        if (accepted) {
          acceptedBy.set(accepted, (acceptedBy.get(accepted) ?? 0) + 1);
        } else {
          mistyped.push(
            `${op.id.padEnd(11)} ${op.name.padEnd(30)} ours: ${op.stack.html.padEnd(26)} ref: ${ref.stack}`,
          );
        }
      }
    }
  }

  // Reference -> ours.
  for (const entry of reference) {
    if (!COVERED.has(entry.prefix)) continue;
    const id = opcodeId(entry.prefix, entry.code);
    const op = ours.get(id);
    if (!op) {
      missing.push(`${id.padEnd(11)} ${entry.name}  (no such slot in our data)`);
    } else if (!op.name) {
      missing.push(`${id.padEnd(11)} ${entry.name}  (we show this slot as unassigned)`);
    }
  }

  const report = (title: string, lines: string[]) => {
    console.log(`\n== ${title} (${lines.length}) ==`);
    for (const line of lines) console.log(`  ${line}`);
  };

  console.log(
    `reference: ${reference.length} instructions; ` +
      `ours: ${data.opcodes.filter((o) => o.name && checked(o)).length} named ` +
      `in covered sections`,
  );

  report('In the reference, missing or unnamed here', missing);
  report('Named here, absent from the reference', extra);
  report('Named differently', renamed);
  report('Stack signature differs from the reference', mistyped);
  report(
    'Differences already accounted for',
    [...acceptedBy].map(([reason, n]) => `${String(n).padStart(3)} × ${reason}`),
  );

  console.log(`\nSkipped: ${historical} legacy or withdrawn encodings, kept as history.`);

  const unexplained = missing.length + extra.length + renamed.length + mistyped.length;
  console.log(
    unexplained
      ? `\n${unexplained} difference(s) need a decision.`
      : '\nNothing unexplained.',
  );
  if (unexplained) process.exitCode = 1;

  const uncovered = data.opcodes.filter((o) => o.name && !checked(o)).length;
  console.log(
    `\nNot checked: ${uncovered} instructions with no reference — the ` +
      `reference-typed strings proposal, which no toolchain here implements.`,
  );
}

main();
