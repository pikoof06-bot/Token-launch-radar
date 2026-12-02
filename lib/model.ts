// Token Radar model "radar-3": one sealed snapshot in, one ranked board out.
//
// The board ranks protocols that record no token yet (no market cap, no CoinGecko id, no symbol in
// the snapshot). It always covers every slug on the snapshot's watchlist, then adds every other
// rankable pre-token protocol below the watchlist floor: the early rows the radar exists to find.
// Protocols whose token already trades are never ranked; they form the comparable set the model
// prices against, and the dashboard shows them apart with their real market caps.
//
// Implied value is one deterministic function of the snapshot's own figures:
//
//   implied = round( tvl_usd x category_multiple x growth_multiplier
//                    x maturity_multiplier x breadth_multiplier )
//
//   category_multiple   median market-cap/TVL ratio of the live-token protocols in the same
//                       category (at least 3 of them, else the global median), clamped to
//                       [0.05, 3.0]. It is what the market already pays per dollar of TVL for
//                       comparable protocols whose token trades. Three robustness steps guard
//                       it (radar-3): exchange (CEX) rows are left out of the comparable set
//                       because their "TVL" is exchange reserves, not protocol deposits;
//                       ratios are winsorized to [0.01, 10] so a tiny-TVL artifact (the
//                       snapshot's largest raw ratio is 400x) cannot move a quartile; and a
//                       category median from few comparables is shrunk toward the global
//                       median with weight n/(n+5), so a 3-protocol category cannot price a
//                       whole board row on its own. The category's 25th and 75th percentile
//                       multiples (shrunk the same way) give the low/high scenario values
//                       the dashboard shows beside the base value: model scenarios, not
//                       predictions.
//   growth_multiplier   1 + clamp(change_7d, -50, 100) / 100 x 0.4; an unreported change counts
//                       as neutral (1.0) and the row says so.
//   maturity_multiplier 0.55 + min(age_days, 1460) / 1460 x 0.45, where age_days runs from the
//                       day DefiLlama first listed the protocol to the snapshot date; an unknown
//                       listing date counts as 365 days. A protocol that has run longer with no
//                       token has the longer track record behind its eventual launch.
//   breadth_multiplier  1 + min(chains - 1, 4) x 0.03: a protocol already live on several chains
//                       reaches more of the market its token would trade to.
//
// No protocol name is special-cased and no figure is invented: every input is a snapshot field,
// every constant is stated here and on the dashboard, and the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated on the dashboard exactly as they are used here. */
export interface ModelConstants {
  multiple_floor: number;
  multiple_cap: number;
  min_comparables: number;
  winsor_floor: number;
  winsor_cap: number;
  shrink_k: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_per_chain: number;
  breadth_max_extra_chains: number;
}

export const MODEL: ModelConstants = {
  multiple_floor: 0.05,
  multiple_cap: 3.0,
  min_comparables: 3,
  winsor_floor: 0.01,
  winsor_cap: 10,
  shrink_k: 5,
  growth_weight: 0.4,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1460,
  unknown_age_days: 365,
  breadth_per_chain: 0.03,
  breadth_max_extra_chains: 4,
};

/** The model's version label, named on the dashboard. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the dashboard's comparable view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step before it is flattened to the board's string form. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    multiple_low: number;
    multiple_high: number;
    implied_low_usd: number;
    implied_high_usd: number;
    comparables: number;
    growth_pct: number;
    growth_reported: boolean;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one board row; farm plans are derived in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  category_multiple: number;
  multiple_low: number;
  multiple_high: number;
  comparables: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
}

/** A live-token protocol: the market's own value, shown apart from the model. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl_ratio: number | null;
}

/** Everything the dashboard renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  comparable_size: number;
  global_multiple: number;
  global_low: number;
  global_high: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Whole days from a listing date to the snapshot date; null when either is absent or invalid. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a list of ratios, from a sorted copy so the result never depends on input order. */
function median(values: number[]): number {
  const sorted = [...values].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A nearest-rank percentile of a list, from a sorted copy: deterministic, no interpolation. */
function percentile(values: number[], f: number): number {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(f * (sorted.length - 1))))]!;
}

/** Whether a protocol records no token at all in the snapshot. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Categories whose product is a wrapped, staked or bridged form of a token that already trades. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/**
 * Whether a pre-token protocol belongs on the board at all. The watchlist's own rule is applied
 * to the early rows too, so a wrapped or staked product of a traded token is never ranked as if
 * its launch were still to come. Watchlist slugs are always kept: the list is the floor.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name) || WRAPPED_WORD.test(p.name) || EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/** One category's pricing: the (shrunk) median multiple, its scenario quartiles, and its count. */
export interface CategoryPricing {
  multiple: number;
  low: number;
  high: number;
  count: number;
}

/** The comparable set: live-token protocols with both a market cap and TVL, and their ratios. */
export interface Comparables {
  global_multiple: number;
  global_low: number;
  global_high: number;
  by_category: Map<string, CategoryPricing>;
  size: number;
}

export function buildComparables(snapshot: Snapshot, model: ModelConstants = MODEL): Comparables {
  const clamp = (n: number): number => Math.min(model.multiple_cap, Math.max(model.multiple_floor, n));
  const winsor = (n: number): number => Math.min(model.winsor_cap, Math.max(model.winsor_floor, n));
  const ratiosByCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    // CEX rows are exchange reserves, not protocol deposits: their mcap/TVL is not a
    // comparable price for a protocol token, so they never enter the set.
    if (isPreToken(p) || p.category === 'CEX' || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    const w = winsor(ratio);
    all.push(w);
    const key = p.category ?? 'Other';
    const list = ratiosByCategory.get(key) ?? [];
    list.push(w);
    ratiosByCategory.set(key, list);
  }
  const globalMedian = all.length > 0 ? median(all) : 0.25;
  const globalLow = all.length > 0 ? percentile(all, 0.25) : globalMedian;
  const globalHigh = all.length > 0 ? percentile(all, 0.75) : globalMedian;
  // A category figure from few comparables is pulled toward the global figure with
  // weight n/(n+shrink_k): with n=3 the category keeps 3/8 of its own median.
  const shrink = (own: number, global: number, n: number): number => round4(clamp((n / (n + model.shrink_k)) * own + (model.shrink_k / (n + model.shrink_k)) * global));
  const byCategory = new Map<string, CategoryPricing>();
  for (const key of [...ratiosByCategory.keys()].sort()) {
    const list = ratiosByCategory.get(key)!;
    if (list.length < model.min_comparables) continue;
    byCategory.set(key, {
      multiple: shrink(median(list), globalMedian, list.length),
      low: shrink(percentile(list, 0.25), globalLow, list.length),
      high: shrink(percentile(list, 0.75), globalHigh, list.length),
      count: list.length,
    });
  }
  return {
    global_multiple: round4(clamp(globalMedian)),
    global_low: round4(clamp(globalLow)),
    global_high: round4(clamp(globalHigh)),
    by_category: byCategory,
    size: all.length,
  };
}

/** The category pricing one protocol is priced with, and how many comparables stand behind it. */
export function categoryMultiple(p: SnapshotProtocol, comparables: Comparables): CategoryPricing {
  const hit = comparables.by_category.get(p.category ?? 'Other');
  return hit !== undefined
    ? hit
    : { multiple: comparables.global_multiple, low: comparables.global_low, high: comparables.global_high, count: comparables.size };
}

/** Every multiplier and the implied value one protocol gets under the model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  comparables: Comparables,
  model: ModelConstants = MODEL,
): { implied: number; impliedLow: number; impliedHigh: number; multiple: number; multipleLow: number; multipleHigh: number; comparableCount: number; growthPct: number; growthReported: boolean; growthMult: number; maturityMult: number; breadthMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const growthReported = protocol.change_7d !== null && Number.isFinite(protocol.change_7d);
  const growthPct = growthReported ? Math.min(model.growth_cap, Math.max(model.growth_floor, protocol.change_7d!)) : 0;
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_max_extra_chains) * model.breadth_per_chain;
  const { multiple, low, high, count } = categoryMultiple(protocol, comparables);
  const value = (m: number): number => Math.min(100_000_000_000_000, Math.max(1, Math.round(protocol.tvl_usd * m * growthMult * maturityMult * breadthMult)));
  const implied = value(multiple);
  // Scenario band: the same row priced at the category's 25th/75th percentile multiple.
  // A model scenario range, never a prediction; ordered so low <= base <= high always.
  const impliedLow = Math.min(implied, value(low));
  const impliedHigh = Math.max(implied, value(high));
  return { implied, impliedLow, impliedHigh, multiple, multipleLow: low, multipleHigh: high, comparableCount: count, growthPct, growthReported, growthMult, maturityMult, breadthMult, age };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, comparables: Comparables, model: ModelConstants = MODEL): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlist = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of, comparables, model) }));
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    on_watchlist: watchlist.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      category_multiple: round4(s.multiple),
      multiple_low: round4(s.multipleLow),
      multiple_high: round4(s.multipleHigh),
      implied_low_usd: s.impliedLow,
      implied_high_usd: s.impliedHigh,
      comparables: s.comparableCount,
      growth_pct: s.growthPct,
      growth_reported: s.growthReported,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      breadth_multiplier: round4(s.breadthMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string, with its cost and time labelled as estimates, inside the gate's limits. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost (estimate): ${step.cost}. Time (estimate): ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core farming action, in words a reader can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a small amount against it and repay, so both sides of the market record your wallet.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and make one swap through it, so the pool and the router both record your wallet.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds in one app on the far side.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name}, keep the receipt token, and delegate or restake it once if the app offers it.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name}, open one small hedged position, and close it after a day so the trade is recorded.`;
  if (c.includes('prediction')) return `Fund $${capital} and take one position on ${name} in a market that resolves within a month.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares in the same wallet.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it rather than selling at once.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} through ${name} and hold it in the farming wallet.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for its full term.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and complete one more action in its app, such as a second deposit or a vote.`;
}

/** The weekly repeat action for the category, so the plan names the verb the protocol records. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'add a small supply or repay a slice of the borrow';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'make one small swap through the pool or top up the liquidity';
  if (c.includes('bridge')) return 'bridge a small amount back or onward';
  if (c.includes('staking') || c.includes('restak')) return 'add a small amount to the stake or claim and restake any reward';
  if (c.includes('perpetual') || c.includes('derivative')) return 'open and close one small position';
  if (c.includes('prediction')) return 'take one small position in a short-dated market';
  if (c.includes('curator') || c.includes('allocator')) return 'top up the vault deposit by a small amount';
  if (c.includes('stable') || c.includes('rwa')) return 'mint or buy a small amount more and hold it';
  if (c.includes('insurance')) return 'extend or top up the cover by a small amount';
  return 'make one more small deposit';
}

/**
 * A protocol's farm plan, derived from its own snapshot record: category decides the action
 * and the weekly repeat, TVL the capital, age the hold, chains the breadth step, a steep
 * seven-day fall a caution step and a seven-day surge a sizing step. Costs and times are
 * estimates for planning, never promises of a reward.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm with ${p.name}, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Repeat one qualifying action each week on ${p.name}: ${weeklyActionFor(p)}, or vote in governance if a vote is open.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity spans more than one snapshot window.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
  ];
  if (p.chains.length > 1) {
    steps.push({
      text: `Repeat the core action once on ${p.chains[1]!}, the protocol's second chain, so the wallet is recorded on both deployments.`,
      cost: 'about $5 of gas plus a small second deposit',
      time: '15 minutes',
    });
  }
  if (p.change_7d !== null && p.change_7d <= -20) {
    steps.push({
      text: `TVL fell ${Math.abs(Math.round(p.change_7d))}% in seven days: start with half the capital, check the protocol's own status page, and add the rest only if the fall stops.`,
      cost: 'no extra cost; it limits the capital at risk',
      time: '10 minutes of checking',
    });
  }
  if (p.change_7d !== null && p.change_7d >= 100) {
    steps.push({
      text: `TVL more than doubled in seven days (+${Math.round(p.change_7d)}%): that pace usually means a fresh listing or a short incentive, so enter with half the capital and add the rest a week later if TVL holds.`,
      cost: 'no extra cost; it stages the capital',
      time: '10 minutes of checking',
    });
  }
  steps.push(
    {
      text: `Before withdrawing, open the protocol's own points or rewards page and claim only from the link it publishes; never pay anyone to claim.`,
      cost: 'no fee to check',
      time: '10 minutes',
    },
    {
      text: `Log the wallet, the dates and every transaction hash so you can prove the activity, repeat it, or unwind it cleanly.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return steps.slice(0, 12);
}

/** The live-token protocols by market cap, the comparable set the dashboard shows apart. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl_ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    on_watchlist: row.on_watchlist,
    implied_value_usd: row.implied_value_usd,
    implied_low_usd: row.model.implied_low_usd,
    implied_high_usd: row.model.implied_high_usd,
    category_multiple: row.model.category_multiple,
    multiple_low: row.model.multiple_low,
    multiple_high: row.model.multiple_high,
    comparables: row.model.comparables,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot alone. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comparables = buildComparables(snapshot, model);
  const board = buildBoard(snapshot, comparables, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watchlist.has(r.slug)).length,
    live_size: live.length,
    comparable_size: comparables.size,
    global_multiple: comparables.global_multiple,
    global_low: comparables.global_low,
    global_high: comparables.global_high,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100 to 4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `the board names ${r.slug}, which the snapshot does not list`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}`;
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (!Number.isSafeInteger(r.model.implied_low_usd) || !Number.isSafeInteger(r.model.implied_high_usd) || r.model.implied_low_usd < 1 || r.model.implied_low_usd > r.implied_value_usd || r.model.implied_high_usd < r.implied_value_usd || r.model.implied_high_usd > 100_000_000_000_000) return `${r.slug} has a scenario band ${r.model.implied_low_usd}..${r.model.implied_high_usd} around ${r.implied_value_usd}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  return null;
}

/** The dashboard's whole dataset as one script: no fetch, no network, byte-stable. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
