# phyloguessr

Geoguessr but for ... animals and plants and stuff

## Live site

Wooo bought a domain name and everything

https://phyloguessr.com

## Screenshot

![](img/1.png)

## Data scripts

Run with `pnpm <name>`. All except `build-easy-scenarios` use the network.

- `update-data`: full pipeline (taxonomy, images, scenarios, tests, build)
- `build-easy-scenarios`: bundle `scenarios/*.json` into
  `public/taxonomy/easy-scenarios.json`
- `verify-taxids`: check curated organism NCBI tax IDs against their scientific
  names
- `fix-scenario-images`: replace non-Wikipedia image URLs in `scenarios/*.json`
  (then run `build-easy-scenarios`)
- `patch-curated-taxonomy`: graft curated and scenario species missing from
  `parents.json` without a full rebuild (then run
  `node scripts/split-taxonomy.mjs`)
- `import-wikidata-images`: fetch Wikidata species images for `build-taxonomy`

## Footnote

Based on original list from https://github.com/cmdcolin/oddbiology

Used Claude Code Opus 4.6 to assist coding and generate descriptions. I don't
necessarily have a reason to doubt what it says but welcome to check.

Also welcome other ideas for interesting trivia questions

## Fun trivia

I once attended a an event called "Science on Tap" in Columbia, MO that did this
type of trivia live and it was incredibly entertaining

Feel free to use this for similar entertainment or whatever other purposes you
want

## LICENSE

MIT
