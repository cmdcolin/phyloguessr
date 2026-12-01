# PhyloGuessr

Two files are generated, and the next build overwrites a hand edit:

- `public/taxonomy/easy-scenarios.json`: edit `scenarios/*.json`, then run
  `pnpm build-easy-scenarios`. Each scenario sets `"difficulty"`: `"easy"` when
  all three species are recognizable names, `"tricky"` for obscure species or
  surprising relatives. The `/easy` and `/tricky` modes each play one
  difficulty.
- `src/data/clade-hints.json`: hand-written hints go in `landmarks`
  (`src/utils/taxonomy.ts`); to drop a misleading Wikidata name, add the taxon to
  `REJECTED_TAXA` in `scripts/build-clade-hints.mjs`. Then run
  `pnpm build-clade-hints`.

`pnpm update-data` rebuilds everything.
