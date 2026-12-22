# wasm-ops

Chart of WebAssembly Instructions — every instruction with its byte encoding,
stack signature and description.

<https://wasm-chart.pengowray.com>

## How it fits together

The opcode data and the way it is displayed are separate. `data/` is the source
of truth; everything on the page is generated from it.

```
data/*.json      one file per section — the opcodes themselves
content/*.html   the page's prose (intro, further reading)
src/model/       the typed opcode model, name decomposition, categories, the
                 immediate-operand kinds, and the view logic that turns options
                 into an ordered layout
src/render/      HTML generation, used by both the build and the client
src/client/      browser behaviour: rearranging, highlighting, detail panel,
                 navigation map, editable WAT examples
src/examples/    the WAT example for each instruction
src/wat/         compiling and running an example, in the browser or in Node
src/build/       the static site generator
compiler/        the WAT compiler: a small Rust wrapper around wasm-tools, and
                 the .wasm file built from it
scripts/         extraction from the old page, verification, dev server
```

`src/model/view.ts` and `src/render/items.ts` run in both places: the build uses
them to emit the page, and the client uses the same code to rearrange it. There
is one implementation of the layout, so the static page and the interactive one
cannot drift apart.

## Working on it

```bash
npm install
npm run build     # generate dist/
npm run serve     # preview it at http://localhost:10303
npm run verify    # check the data
npm run verify:examples # compile every WAT example, and run those that Node supports
npm run audit     # compare the data with wabt's opcode table; fails on unexplained differences
npm run typecheck
```

To change what an instruction says, edit its entry in `data/<section>.json` and
rebuild. Nothing needs to be edited in two places.

Anything that follows from the data rather than being written down — the byte
encoding breakdown, the navigation map — is generated in the browser rather than
baked into the HTML, so the page does not carry hundreds of copies of the same
derived markup.

An instruction's immediate operands are recorded as which *kinds* it takes and
in what order. What a `memarg` is, that a `typeidx` is a `u32`, which bytes the
ordering immediate of an atomic read-modify-write may hold — those are facts
about the kind, written once in `src/model/immediates.ts`. The short form shown
beside the instruction name is derived from the same list, so the two spellings
of an operand cannot disagree.

`npm run extract` was the one-time conversion of the legacy `docs/index.html`
into `data/`. It emits the pre-2026 shape, which the loader no longer reads, so
it now refuses without `--force`; the parsing is kept as the record of how the
conversion was done.

## WAT examples

Every named instruction has an example that can be edited and run. Those for
control flow, memory, references and proposals are written by hand; those for
numeric and vector instructions are built from the stack signature, with
operands chosen in `src/examples/numeric.ts`.

Examples are compiled by `compiler/wat-compiler.wasm`. The file is committed, so
only changing the compiler needs Rust:

```bash
./compiler/build.sh   # needs the wasm32-unknown-unknown target
```

wasm-tools has no half-precision or stringref instructions, so the examples for
those two proposals are compiled by [watr](https://www.npmjs.com/package/watr).

Browsers do not run examples for unfinished proposals by default. The playground
shows the result that was recorded for them in
`src/examples/proposal-results.json`. To record it again, after changing one of
those examples or when a new version of Chrome enables a proposal:

```bash
CHROME=/path/to/chrome npm run record:proposals
```

Some examples have no recorded result, because Chrome does not implement the
instruction even with its flags for proposals.

## Verification

`npm run verify` checks that:

- every opcode's id and byte encoding agree with its prefix and code
- each section's opcodes are contiguous from its declared start
- every named instruction has a stack signature, bar the five delimiters
  (`else`, `catch`, `end`, `delegate`, `catch_all`) that have no stack effect of
  their own
- every immediate names a kind the renderer knows
- no visible text has been lost relative to the original page

`npm run verify:examples` compiles every example, checks that the module contains
the bytes that the chart lists for the instruction, and runs the examples that
do not need a proposal.

The last check of `npm run verify` compares against `data/.legacy-help.json`, a snapshot of the old
page's help fragments. It is a migration safety net: once the opcode data has
been revised on its own terms the comparison stops being meaningful, and the
snapshot along with that check should be dropped.

## Publishing

Pushing to `main` builds the site and deploys it to GitHub Pages via
`.github/workflows/pages.yml`. `compiler/wat-compiler.wasm` and
`src/examples/proposal-results.json` are the only generated files that are
committed.

`docs/` holds the previous hand-written version. The build copies it to `/old/`
on the site and takes the custom domain from `docs/CNAME`, so keep the folder.

## Licence

MIT or Apache-2.0, at your option.
