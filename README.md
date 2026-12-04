# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/pikoof06-bot/Token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/pikoof06-bot/Token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's `token-radar-01` bounty. It reads a sealed DefiLlama
snapshot, ranks the protocols that record no token yet by an implied value, and writes a static
dashboard a reader can search, sort and filter — each protocol with the concrete steps to farm it.

## How it runs

Node 22, standard library only, no network:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Outputs: `board.json` (the ranked board), `data.js` (the dashboard's data), `dashboard/`,
`screenshots/` and `dossier.json` (written with `buildDossier` from `vendor/makefun-board.ts`).
Two clean runs on the same snapshot write the same bytes.

## The model (radar-3)

```
implied = round( tvl_usd x category_multiple x growth_multiplier
                 x maturity_multiplier x breadth_multiplier )
```

- **category_multiple** — median market-cap/TVL of the live-token protocols in the same
  category (at least 3, else the global median), clamped to 0.05–3.0. Radar-3 adds three
  robustness steps, each checked against the snapshot's own comparable distribution
  (128 live-token protocols; raw mcap/TVL runs from ~0 to 400x, median 0.22, quartiles
  0.05 / 1.06):
  - exchange (CEX) rows are excluded from the comparable set — their "TVL" is exchange
    reserves, not protocol deposits (9 rows, ratios up to 69x);
  - ratios are winsorized to 0.01–10 before any median or quartile, so a tiny-TVL artifact
    cannot move a category figure;
  - a category median from few comparables is shrunk toward the global median with weight
    n/(n+5) — a 3-protocol category keeps 3/8 of its own median — because small-sample
    medians are noisy (e.g. Cross Chain Bridge: n=4, quartiles 0.24 / 3.62).
- **scenario range** — every row also carries `implied_low_usd` / `implied_high_usd`: the
  same row priced at its category's 25th / 75th percentile multiple (shrunk the same way),
  all other multipliers unchanged. Model scenarios showing sensitivity to the multiple,
  not predictions.
- **growth_multiplier** — `1 + clamp(change_7d, -50%, 100%) x 0.4`; unreported growth is neutral.
- **maturity_multiplier** — `0.55 + min(age_days, 1460) / 1460 x 0.45`; age runs from the first
  DefiLlama listing to the snapshot date, unknown listings count as 365 days.
- **breadth_multiplier** — `1 + min(chains - 1, 4) x 0.03`.

The board covers every watchlist protocol plus every other rankable pre-token protocol.
Wrapped/staked/bridged products of traded tokens, versioned pool names and exchange-branded
products are excluded. Live-token protocols are never ranked; they are the comparable set.

Implied value is the model's claim about what a launch could be worth if the protocol's record
stayed as the snapshot shows it. It is not a prediction that a token will launch, and no
funding, revenue, launch date or airdrop is asserted. Farm-plan costs and times are estimates.

## Layout

- `main.ts` — entrypoint: snapshot in, board + dashboard + dossier out
- `lib/model.ts` — the model, the board builder, farm plans, snapshot parsing and gate checks
- `dashboard/` — `index.html`, `app.css`, `app.js`: the static page (dark graphite/emerald)
- `screenshots/` — the board, a detail view and a filtered view
- `vendor/makefun-board.ts` — make.fun's dossier library, unchanged
