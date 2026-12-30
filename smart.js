/* OnePlan: plain-English search for analytics, and the live updates that pop up. No screen code. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), P = root.PLAN || require('./plan.js'), M = root.MD || require('./master.js'), G = root.AN || require('./analytics.js');

  // ---------- plain-English search ----------
  var PLACES = [[0, 'italy|italian|milan'], [1, 'spain|spanish|madrid'], [2, 'greece|greek|athens'], [3, 'portugal|portuguese|lisbon']];
  var GROUPS = [['impulse', 'impulse|sticks?|cones?|loll(?:y|ies)'], ['tubs', 'take.?home|tubs?'], ['multi', 'multi.?packs?|family packs?|[0-9]+.packs?']];
  // the first topic that fits is taken out of the sentence, so "why were sales lost" is not also about sales
  var TOPICS = [
    ['demand against last year', /(compared? (with|to)|against|versus|vs|than|on) last year|year.on.year|growth|grow/, ['yoy']],
    ['lost sales', /\blost\b|\bloss(es)?\b|\blos(e|ing)\b|missed sales|stock.?outs?|out of stock|ran out/, ['lost_why', 'lost_week', 'lost_product']],
    ['order fill rate', /fill.?rate|\bfill\b|service( level)?|delivered/, ['fill_week', 'fill_country']],
    ['reasons for changes', /reasons?|judge?ment|local knowledge/, ['reason', 'size', 'updown']],
    ['planner changes', /overrid\w*|planners?|by hand|manual\w*|changes made|value added/, ['ov_result', 'ai_final', 'ov_share', 'fva_country', 'fva_product', 'reason', 'saved', 'top']],
    ['forecast accuracy', /accura\w*|how good|reliab\w*/, ['acc_week', 'acc_country', 'acc_product', 'ai_final']],
    ['forecast bias', /\bbias\w*|too (high|low|much|little)|over.?forecast\w*|under.?forecast\w*/, ['bias_week', 'bias_product', 'lean']],
    ['forecast misses', /miss(es)?\b|errors?|worst|mistakes?/, ['miss', 'saved', 'top']],
    ['heat', /heat\w*|\bhot\b|weather|temperature/, ['heat', 'hot', 'drivers']],
    ['promotions', /promo\w*|offers?|discount\w*/, ['promo', 'drivers']],
    ['prices', /pric\w*/, ['drivers']],
    ['stock', /stock|inventor\w*|cover/, ['cover_week', 'cover_product']],
    ['factory capacity', /capacity|factor(y|ies)|utili[sz]\w*|production|produc(e|ed|ing)\b|\bmade\b/, ['capacity', 'dem_made']],
    ['budget', /budget\w*|finance|revenue|target/, ['bud_week', 'bud_country', 'bud_group']],
    ['what moved demand', /drivers?|what moved|why did demand|causes?/, ['drivers']],
    ['share by product group', /\bmix\b|\bshare\b|split/, ['mix']],
    ['the forecast', /forecast\w*|\bplan\b/, ['fc_actual', 'acc_week', 'bias_week']],
    ['demand', /demand|sales|sold|sell\w*|volume/, ['fc_actual', 'mix', 'yoy', 'drivers']]];
  var MONTH = [[1, 4], [5, 8], [9, 13], [14, 17], [18, 22], [23, 26], [27, 30], [31, 35], [36, 39], [40, 43], [44, 48], [49, 52]], MN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  var NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, thirteen: 13, twenty: 20 };
  function at(k) { return k >= 27 ? G.W0 + k - 27 : G.W0 + 26 + k - 1; }                      // week of the year to its place in the history
  function off(a, b) { var d = [], i, j; for (i = 0; i <= a.length; i++) { d[i] = [i]; for (j = 1; j <= b.length; j++) d[i][j] = i ? Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; } return d[a.length][b.length]; }
  function swapped(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length - 1; i++) if (a[i] !== b[i]) return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); return false; }      // two letters the wrong way round
  var KNOWN = 'italy spain greece portugal forecast accuracy budget promotion inventory capacity planner planners override overrides weather multipacks impulse'.split(' ');
  function tidy(q) { return q.toLowerCase().replace(/[’`]/g, '\'').replace(/[?!.,;]/g, ' ').replace(/\b[a-z]{5,}\b/g, function (w) { if (KNOWN.indexOf(w) >= 0) return w; for (var i = 0; i < KNOWN.length; i++) if (Math.abs(KNOWN[i].length - w.length) < 2 && w[0] === KNOWN[i][0] && (off(w, KNOWN[i]) === 1 || swapped(w, KNOWN[i]))) return KNOWN[i]; return w; }).replace(new RegExp('\\b(' + Object.keys(NUM).join('|') + ')\\b(?=\\s+(weeks?|months?|days?))', 'g'), function (w) { return NUM[w]; }); }
  function parse(q) {
    var s = ' ' + tidy(q) + ' ', o = { at: [], f: [], from: null, to: null, n: 0, topic: '', ms: [], cap: false }, m;
    // places: named ones, or all but the ones after "except"
    var no = '(?:except|excluding|without|but not|not|other than)(?: for| in)?\\s+(?:[a-z]+ and )?', out = []; PLACES.forEach(function (p) { if (new RegExp('\\b' + no + '(?:' + p[1] + ')\\b').test(s)) out.push(p[0]); else if (new RegExp('\\b(?:' + p[1] + ')\\b').test(s)) o.at.push(p[0]); });
    if (out.length) { var also = /\b(?:except|excluding|without|but not|not|other than)\b.*\band\b/.test(s) ? o.at : []; o.at = [0, 1, 2, 3].filter(function (i) { return out.indexOf(i) < 0 && also.indexOf(i) < 0; }); } if (o.at.length === 4) o.at = [];
    PLACES.forEach(function (p) { s = s.replace(new RegExp('\\b(?:' + p[1] + ')\\b', 'g'), ' '); });
    GROUPS.forEach(function (g) { var x = new RegExp('\\b(?:' + g[1] + ')\\b', 'g'); if (x.test(s)) { o.f.push(g[0]); s = s.replace(x, ' '); } }); if (o.f.length === 3) o.f = [];
    // time
    function span(a, b) { o.from = Math.max(G.W0, Math.min(a, b)); o.to = Math.min(G.W1, Math.max(a, b)); } function last(n) { o.cap = n > 52; n = Math.max(1, Math.min(52, n)); o.n = n; span(G.W1 - n + 1, G.W1); }
    var cmp = TOPICS[0][1].test(s), t = cmp ? s.replace(/last year/g, ' ') : s;
    if ((m = t.match(/weeks?\s+(\d{1,2})\s*(?:to|-|until|and|through)\s*(?:week\s*)?(\d{1,2})/)) && +m[1] >= 1 && +m[1] <= 52 && +m[2] >= 1 && +m[2] <= 52) span(at(+m[1]), at(+m[2]));
    else if ((m = t.match(/since week\s+(\d{1,2})/)) && +m[1] >= 1 && +m[1] <= 52) span(at(+m[1]), G.W1);
    else if ((m = t.match(/(?:last|past|previous|recent)?\s*(\d{1,3})\s*(week|month|day)s?/)) && +m[1] > 0) last(m[2] === 'week' ? +m[1] : m[2] === 'month' ? Math.round(+m[1] * 13 / 3) : Math.max(1, Math.round(+m[1] / 7)));
    else if ((m = t.match(/week\s+(\d{1,2})\b/)) && +m[1] >= 1 && +m[1] <= 52) span(at(+m[1]), at(+m[1]));
    else if (/(last|past|this) week/.test(t)) last(1); else if (/(last|past|this) month/.test(t)) last(4); else if (/quarter/.test(t)) last(13); else if (/half.?year/.test(t)) last(26); else if (/(last|past|this|whole|full) year|12 months|all year/.test(t)) last(52);
    else if (/\bsummer\b/.test(t)) span(at(27), at(35)); else if (/\bwinter\b/.test(t)) span(at(49), at(8)); else MN.forEach(function (n, i) { if (o.from === null && new RegExp('\\b(in|for|during|of|since) ' + n + '[a-z]*\\b').test(t)) span(at(MONTH[i][0]), /since/.test(t) ? G.W1 : at(MONTH[i][1])); });
    // topic, narrowed by "by country", "by product" or "by week"
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i][1].test(s)) { o.topic = TOPICS[i][0]; o.ms = TOPICS[i][2].slice(); break; }
    var by = /by (country|location|market|place)/.test(s) ? /country|yoy|lean/ : /by (products?|sku|item|group)/.test(s) ? /product|group|mix|miss/ : /by week|per week|week by week|over time|trend/.test(s) ? /week|actual|share|final|saved|promo|made|capacity/ : null, keep = by ? o.ms.filter(function (x) { return by.test(x); }) : []; if (keep.length) o.ms = keep;
    if (!o.ms.length) { var g = G.search(s.replace(/\b(week|weeks|country|product|month|year|last|show)\b/g, ' ')); if (g) { o.ms = [g.id]; o.topic = g.n.toLowerCase(); } }
    if (o.f.length && o.f.indexOf('impulse') < 0) o.ms = o.ms.filter(function (x) { return x !== 'heat'; });
    o.ok = !!(o.at.length || o.f.length || o.from !== null || o.ms.length); return o;
  }
  var TRY = ['Why did we lose sales in Italy?', 'Forecast accuracy for tubs, last 8 weeks', 'Did planner changes help in Spain and Portugal?', 'Budget by country, last quarter'];

  // ---------- live updates: one at a time, built from the plan as it stands ----------
  var FEED = [
    function (c) { return { id: 'sales', kind: 'note', by: 'analyst', t: 'New sales data has arrived', s: 'Sunday’s sales from ' + AI.num(FX.storesIn([0, 1, 2, 3])) + ' stores are in. No new change passed the ' + FX.rule.limit + '% limit.', go: { step: 'check' } }; },
    function () { var s = M.STOCK.map(function (x, i) { return [i, P.SUP.stock * x]; }).sort(function (a, b) { return a[1] - b[1]; })[0], l = M.LOCS.filter(function (q) { return q.ci === s[0]; })[0]; return { id: 'freezer', kind: 'alert', sev: 'medium', by: 'sentinel', t: 'Low stock in ' + l.wh + ', ' + l.n, s: AI.num(s[1]) + ' units of impulse ice cream are left, the least of the four warehouses.', go: { step: 'data', tab: 'stock' } }; },
    function (c) { return { id: 'weather', kind: 'note', by: 'explainer', t: 'The weather forecast was updated', s: 'Still ' + AI.one(AI.degrees(c.states.heat)) + '° above normal. The heatwave forecast stays at ' + (AI.pct(c.states.heat.done ? c.states.heat.done.v : AI.now(c.states.heat)) || '0%') + '.', go: { step: 'review', id: 'heat' } }; },
    function (c) { var o = FX.active().filter(function (i) { return !c.states[i].done; }); return o.length ? { id: 'open', remind: true, kind: 'alert', sev: 'high', by: 'analyst', t: o.length === 1 ? '1 forecast change is still open' : o.length + ' forecast changes are still open', s: AI.name(o[0]) + ' has been waiting since this morning.', go: { step: 'review', id: o[0] } } : { id: 'open', kind: 'note', by: 'orchestrator', t: 'All forecast changes are decided', s: 'The S&OP summary is up to date.', go: { step: 'summary' } }; },
    function () { return { id: 'factory', kind: 'note', by: 'sentinel', t: 'Bologna can run a weekend shift', s: 'The factory confirmed up to ' + AI.num(P.SUP.shift.units) + ' extra units a week.', go: { step: 'supply' } }; },
    function () { var d = G.make('ai_final', { at: [], from: G.W1 - 12, to: G.W1 }); return { id: 'fva', kind: 'alert', sev: 'medium', by: 'challenger', t: /^\+/.test(d.head) ? 'Planner changes are helping' : 'Planner changes are costing accuracy', s: d.head + ' points over the last 13 weeks. ' + d.say, go: { step: 'analytics', q: 'Did planner changes help?' } }; },
    function (c) { var s = P.supply(c.states); return s.short ? { id: 'gap', remind: true, kind: 'alert', sev: 'high', by: 'sentinel', t: 'Impulse ice cream is ' + P.units(s.short) + ' units short', s: 'The shortage starts in week ' + s.weeks.filter(function (w) { return w.short > 0; })[0].n + '. ' + AI.eur(s.lost) + ' of sales are at risk.', go: { step: 'supply' } } : { id: 'gap', kind: 'note', by: 'sentinel', t: 'Supply covers the plan', s: 'Production and stock are enough in every week.', go: { step: 'supply' } }; },
    function () { return { id: 'truck', kind: 'note', by: 'sentinel', t: 'Hamburg has a truck ready', s: AI.num(P.SUP.move.units) + ' units can move south at ' + '€' + P.SUP.move.each.toFixed(2) + ' each.', go: { step: 'supply' } }; },
    function () { var a = G.make('fill_country', { at: [], from: G.W1 - 3, to: G.W1 }), n = a.labels[a.labels.length - 1]; return { id: 'fill', kind: 'alert', sev: 'low', by: 'analyst', t: n + ' has the lowest order fill rate', s: a.head + ' over the last 4 weeks.', go: { step: 'analytics', q: 'Fill rate by country, last 4 weeks' } }; },
    function (c) { return { id: 'meeting', kind: 'note', by: 'orchestrator', t: 'The S&OP meeting is on Friday at 10:00', s: c.sent ? 'The summary has been sent to everyone.' : 'The draft summary is up to date.', go: { step: 'summary' } }; }];
  function feed(i, c) { return FEED[i % FEED.length](c); }

  root.SMART = { parse: parse, TRY: TRY, feed: feed, count: FEED.length };
  if (typeof module !== 'undefined') module.exports = root.SMART;
})(typeof window !== 'undefined' ? window : globalThis);
