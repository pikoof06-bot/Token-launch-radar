// Token Radar dashboard (model radar-3). Reads window.RADAR from ../data.js and renders the
// ranked pre-token board, the live-token comparable set, and a per-protocol detail drawer.
// No network: every figure shown comes from the sealed snapshot via data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return 'x' + Number(n).toFixed(2); }

  // The model in one function. The page recomputes a row from the snapshot figures and the
  // category multiple board.json carries, so the page and the board are visibly one arithmetic.
  function impliedOf(row, model) {
    var growth = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    growth = Math.min(model.growth_cap, Math.max(model.growth_floor, growth));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var breadth = 1 + Math.min(Math.max((row.chains || []).length - 1, 0), model.breadth_max_extra_chains) * model.breadth_per_chain;
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * maturity * breadth));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // Farm plans: the same derivation lib/model.ts writes to board.json. Category picks the
  // action, TVL the capital, age the hold, chains the breadth step, a steep fall a caution.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ', then borrow a small amount against it and repay, so both sides of the market record your wallet.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s deepest pool on " + chain + ' and make one swap through it, so the pool and the router both record your wallet.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ', then use the bridged funds in one app on the far side.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ', keep the receipt token, and delegate or restake it once if the app offers it.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ', open one small hedged position, and close it after a day so the trade is recorded.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and take one position on ' + name + ' in a market that resolves within a month.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares in the same wallet.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it rather than selling at once.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' through ' + name + ' and hold it in the farming wallet.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active for its full term.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and complete one more action in its app, such as a second deposit or a vote.';
  }
  function weeklyActionFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'add a small supply or repay a slice of the borrow';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'make one small swap through the pool or top up the liquidity';
    if (c.indexOf('bridge') >= 0) return 'bridge a small amount back or onward';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'add a small amount to the stake or claim and restake any reward';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'open and close one small position';
    if (c.indexOf('prediction') >= 0) return 'take one small position in a short-dated market';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'top up the vault deposit by a small amount';
    if (c.indexOf('stable') >= 0 || c.indexOf('rwa') >= 0) return 'mint or buy a small amount more and hold it';
    if (c.indexOf('insurance') >= 0) return 'extend or top up the cover by a small amount';
    return 'make one more small deposit';
  }
  function stepText(step) {
    var s = step.text + ' Cost (estimate): ' + step.cost + '. Time (estimate): ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = capital >= 150 ? 8 : 4;
    var steps = [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm with ' + p.name + ', and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + gas + ' of gas', time: '15 minutes to set up' },
      { text: 'Repeat one qualifying action each week on ' + p.name + ': ' + weeklyActionFor(p) + ', or vote in governance if a vote is open.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity spans more than one snapshot window.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' }
    ];
    if (p.chains && p.chains.length > 1) {
      steps.push({ text: "Repeat the core action once on " + p.chains[1] + ", the protocol's second chain, so the wallet is recorded on both deployments.", cost: 'about $5 of gas plus a small second deposit', time: '15 minutes' });
    }
    if (p.change_7d !== null && p.change_7d !== undefined && p.change_7d <= -20) {
      steps.push({ text: 'TVL fell ' + Math.abs(Math.round(p.change_7d)) + "% in seven days: start with half the capital, check the protocol's own status page, and add the rest only if the fall stops.", cost: 'no extra cost; it limits the capital at risk', time: '10 minutes of checking' });
    }
    if (p.change_7d !== null && p.change_7d !== undefined && p.change_7d >= 100) {
      steps.push({ text: 'TVL more than doubled in seven days (+' + Math.round(p.change_7d) + '%): that pace usually means a fresh listing or a short incentive, so enter with half the capital and add the rest a week later if TVL holds.', cost: 'no extra cost; it stages the capital', time: '10 minutes of checking' });
    }
    steps.push({ text: "Before withdrawing, open the protocol's own points or rewards page and claim only from the link it publishes; never pay anyone to claim.", cost: 'no fee to check', time: '10 minutes' });
    steps.push({ text: 'Log the wallet, the dates and every transaction hash so you can prove the activity, repeat it, or unwind it cleanly.', cost: 'nothing but the log', time: '5 minutes' });
    return steps.map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.category_multiple; bv = b.category_multiple; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark', 'aria-hidden': 'true' }),
        el('span', null, el('span', { class: 'brand-name', text: 'Token Radar' }), el('span', { class: 'brand-sub', text: '  ' + DATA.model_version }))
      ),
      el('div', { class: 'top-meta' },
        el('span', { text: 'snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.comparable_size + ' live comparables' })
      )
    );
  }

  function medianImplied() {
    var vals = DATA.rows.map(function (r) { return r.implied_value_usd; }).sort(function (a, b) { return a - b; });
    if (!vals.length) return 0;
    var mid = Math.floor(vals.length / 2);
    return vals.length % 2 === 1 ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2);
  }

  function lede() {
    var top = DATA.rows[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('p', { class: 'kicker', text: 'Pre-token radar' }),
        el('h1', { text: DATA.board_size + ' protocols with no token on record, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: all ' + DATA.watchlist_size + ' protocols at or above $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL that record no token and are no wrapped or staked product of one that trades. The radar adds ' + DATA.early_size + ' more pre-token protocols below that floor. Implied value is a stated model over the snapshot figures, not a promise that any token will launch.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { class: 'hot', text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live comparables priced from' }), el('b', { text: String(DATA.comparable_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Global median mcap / TVL' }), el('b', { text: fmtMult(DATA.global_multiple) })),
        el('div', { class: 'fact' }, el('span', { text: 'Global scenario band (p25–p75)' }), el('b', { text: fmtMult(DATA.global_low) + ' – ' + fmtMult(DATA.global_high) })),
        el('div', { class: 'fact' }, el('span', { text: 'Median implied value' }), el('b', { text: fmtUsd(medianImplied()) })),
        el('div', { class: 'fact' }, el('span', { text: 'Top of the board' }), el('b', { class: 'hot', text: top ? top.name + ' ' + fmtUsd(top.implied_value_usd) : 'n/a' }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a] || (a < b ? -1 : 1); }).slice(0, 14);
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var minTvl = el('input', { type: 'number', id: 'mintvl', min: '0', step: '5', value: state.minTvl ? String(Math.round(state.minTvl / 1e6)) : '', placeholder: '0', 'aria-label': 'Minimum TVL in millions of dollars' });
    minTvl.addEventListener('input', function () { var v = parseFloat(minTvl.value); state.minTvl = isFinite(v) && v > 0 ? v * 1e6 : 0; render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token board', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live comparables', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    var wrap = el('div', null,
      el('div', { class: 'controls' },
        el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
        el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
        el('div', { class: 'field' }, el('label', { for: 'mintvl', text: 'Min TVL ($M)' }), minTvl),
        el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
        el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' of ' + DATA.board_size + ' rows' : DATA.live.length + ' live-token protocols' })
      )
    );
    if (state.tab === 'pre-token') {
      var chipRow = el('div', { class: 'chiprow', 'aria-label': 'Filter by chain' },
        el('button', { class: 'chip', type: 'button', 'aria-pressed': state.chain === 'all' ? 'true' : 'false', text: 'All chains', onclick: function () { state.chain = 'all'; writeHash(); render(); } }),
        chains.map(function (c) {
          return el('button', { class: 'chip', type: 'button', 'aria-pressed': state.chain === c ? 'true' : 'false', text: c + ' (' + chainCounts[c] + ')', onclick: function () { state.chain = state.chain === c ? 'all' : c; writeHash(); render(); } });
        })
      );
      wrap.appendChild(chipRow);
    }
    return wrap;
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col', 'aria-sort': state.sort === key ? (state.dir < 0 ? 'descending' : 'ascending') : null },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search, the chain chips or the minimum TVL to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; writeHash(); render(); } })
      ));
    }
    var max = DATA.rows[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        class: r.rank <= 3 ? 'top3' : '',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtMult(r.category_multiple) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'badge' + (r.on_watchlist ? ' watch' : ''), text: r.on_watchlist ? 'watchlist' : 'early' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols ranked by implied value. Select a row for its model inputs and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('multiple', 'Mcap/TVL'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'List' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_tvl_ratio === null ? 'n/a' : fmtMult(r.mcap_tvl_ratio) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', null, el('span', { class: 'badge live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Live comparables: these tokens already trade, so their market cap is a fact, not a model. Their mcap/TVL ratios price the pre-token board; they are never ranked on it.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap/TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function methodPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel method' },
      el('h2', { text: 'Methodology — model ' + DATA.model_version }),
      el('div', { class: 'formula', text: 'implied = round( tvl_usd x category_multiple x growth_multiplier x maturity_multiplier x breadth_multiplier )' }),
      el('div', { class: 'grid' },
        el('div', { class: 'cell' }, el('h3', { text: 'Category multiple' }), el('p', { text: 'Median market-cap/TVL of the live-token protocols in the same category (at least ' + m.min_comparables + ' of them, else the global median ' + fmtMult(DATA.global_multiple) + '), clamped to ' + fmtMult(m.multiple_floor) + '–' + fmtMult(m.multiple_cap) + '. It is what the market already pays per dollar of TVL for comparable protocols whose token trades. Exchange (CEX) rows are excluded — their TVL is exchange reserves, not protocol deposits — ratios are winsorized to ' + fmtMult(m.winsor_floor) + '–' + fmtMult(m.winsor_cap) + ' so a tiny-TVL artifact cannot move the figure, and a category median from few comparables is shrunk toward the global median with weight n/(n+' + m.shrink_k + ').' })),
        el('div', { class: 'cell' }, el('h3', { text: 'Scenario range' }), el('p', { text: 'Each detail view also prices the row at its category\'s 25th and 75th percentile multiple (global band ' + fmtMult(DATA.global_low) + '–' + fmtMult(DATA.global_high) + '), shrunk the same way. The low/base/high figures are model scenarios that show how much of the value rests on the multiple; they are not predictions and not a price range anyone has traded at.' })),
        el('div', { class: 'cell' }, el('h3', { text: 'Growth multiplier' }), el('p', { text: '1 + clamp(change_7d, ' + m.growth_floor + '%, ' + m.growth_cap + '%) x ' + m.growth_weight + '. A protocol gaining TVL this week carries momentum into a launch; an unreported change counts as neutral and the row says so.' })),
        el('div', { class: 'cell' }, el('h3', { text: 'Maturity multiplier' }), el('p', { text: m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + '. Age runs from the first DefiLlama listing to the snapshot date: the longer a protocol has run with no token, the longer the record behind its eventual launch. Unknown listing dates count as ' + m.unknown_age_days + ' days.' })),
        el('div', { class: 'cell' }, el('h3', { text: 'Breadth multiplier' }), el('p', { text: '1 + min(chains − 1, ' + m.breadth_max_extra_chains + ') x ' + m.breadth_per_chain + '. A protocol already live on several chains reaches more of the market its token would trade to.' })),
        el('div', { class: 'cell' }, el('h3', { text: 'Who is ranked' }), el('p', { text: 'Every watchlist protocol, plus every other protocol that records no token and is no wrapped, staked or bridged product of one that trades. Wrapped/staked categories, versioned pool names and exchange-branded products are excluded, exactly as the watchlist rule excludes them.' })),
        el('div', { class: 'cell' }, el('h3', { text: 'Farm plans' }), el('p', { text: 'Each plan is derived from the protocol record: category picks the action, TVL the capital, age the hold, chains a second-chain step, and a steep seven-day fall a caution step. Costs and times are labelled estimates for planning.' }))
      ),
      el('p', { class: 'fine', text: 'Implied value is this model\'s claim about what a launch could be worth if the protocol\'s record stayed as the snapshot shows it. It is not a prediction that a token will launch, and no funding, revenue, launch date or airdrop is asserted anywhere on this page. A protocol "records no token" in the snapshot; that is DefiLlama\'s record, not proof that none exists.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function mbar(value, max) {
    return el('div', { class: 'mbar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.min(100, Math.round((value / max) * 100))) + '%' }));
  }

  // A low–base–high bar: the track spans 0..high, the filled span is low..high, the tick is base.
  function scenarioBar(row) {
    var high = Math.max(row.implied_high_usd || 0, 1);
    var lo = Math.round(((row.implied_low_usd || 0) / high) * 100);
    var base = Math.round(((row.implied_value_usd || 0) / high) * 100);
    return el('div', { class: 'scenario', 'aria-hidden': 'true' },
      el('i', { class: 'span', style: 'left:' + lo + '%;width:' + Math.max(1, 100 - lo) + '%' }),
      el('i', { class: 'tick', style: 'left:' + Math.min(99, base) + '%' })
    );
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var recomputed = impliedOf(row, DATA.model);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.on_watchlist ? ' · watchlist' : ' · early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + (row.listed_at ? ' · listed ' + row.listed_at : '') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value — model inputs' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL (snapshot)' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category multiple (' + row.comparables + ' comparables)' }), el('b', { class: 'num', text: fmtMult(row.category_multiple) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: fmtMult(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Age with no token on record' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: fmtMult(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Breadth multiplier (' + (row.chains || []).length + ' chains)' }), el('b', { class: 'num', text: fmtMult(row.breadth_multiplier) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      mbar(row.implied_value_usd, DATA.rows[0].implied_value_usd || 1),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': this page recomputes the row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' An estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Scenario range — model sensitivity' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Low (category p25 multiple ' + fmtMult(row.multiple_low) + ')' }), el('b', { class: 'num', text: fmtUsd(row.implied_low_usd) })),
        el('div', null, el('span', { text: 'Base (category median ' + fmtMult(row.category_multiple) + ')' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'High (category p75 multiple ' + fmtMult(row.multiple_high) + ')' }), el('b', { class: 'num', text: fmtUsd(row.implied_high_usd) }))
      ),
      scenarioBar(row),
      el('p', { class: 'sub', text: 'The same row priced at three points of its category\'s observed mcap/TVL spread, every other multiplier unchanged. Model scenarios that show sensitivity to the multiple — not predictions, and not a range anyone has traded at.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost (estimate): ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(methodPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
