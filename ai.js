/* OnePlan: what the AI says and understands. All figures come from model.js.
   Built-in replies always work. With an API key, a language model reads messages the built-in rules do not understand. */
(function (root) {
  var FX = root.FX || require('./model.js');
  function tot(st) { return FX.storesIn(FX.CASES[st.id].cs); }          // stores behind this forecast

  // ---------- formats ----------
  function pct(v) { v = Math.round(v); return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%'; }
  function pts(v) { v = Math.round(v); return Math.abs(v) + (Math.abs(v) === 1 ? ' point' : ' points'); }
  function eur(v) { v = Math.abs(v); return v >= 999500 ? '€' + (v / 1e6).toFixed(1) + 'M' : '€' + Math.round(v / 1e4) * 10 + 'K'; }
  function num(v) { return Math.round(v).toLocaleString('en-US'); }
  function one(v) { return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '').replace('-', '−'); }
  function weeks(n) { return n + (n === 1 ? ' week' : ' weeks'); }
  var LABEL = { heat: 'Heatwave', promo: 'Retailer promotion', stores: 'New listings', price: 'Price rise', closed: 'Closed stores', gap: 'Unexplained' };

  function fresh(id) { var b = {}, k; for (k in FX.CASES[id].base) b[k] = FX.CASES[id].base[k]; return { id: id, inp: b, manual: null, reason: '', facts: [], done: null, wait: '', msgs: [], open: '' }; }
  function calc(st) { var c = FX.CASES[st.id]; return FX.explain(c.f, c.cs, st.inp); }
  function now(st) { return st.manual === null ? calc(st).show : st.manual; }
  function name(id) { var c = FX.CASES[id]; return FX.FAMILIES[c.f].n + ', ' + c.place; }
  function gapInfo() { return FX.shortfall('multi', 3); }
  function solved(st) { return st.inp.closed > 0 || st.inp.gap !== 0; }
  function degrees(st) { return FX.avgTemp(FX.CASES[st.id].cs) * st.inp.heat; }

  // ---------- what the AI says before anyone asks ----------
  function headline(st) {
    var x = calc(st), d = x.drivers, by = {}; d.forEach(function (q) { by[q.k] = q; });
    var move = x.show > 0 ? 'up ' + x.show + '%' : x.show < 0 ? 'down ' + -x.show + '%' : 'unchanged';
    if (st.manual !== null) return { t: 'You set this to ' + pct(st.manual) + '. My forecast is ' + pct(x.show) + '.', s: st.reason ? 'Your reason: ' + st.reason : 'Please give a reason before you approve it.', ok: !!st.reason };
    if (st.id === 'gap' && !solved(st)) return { t: 'Sales have been ' + Math.round(-gapInfo().pct) + '% below forecast for 3 weeks, and nothing I can see explains it. Do you know why?', s: 'Weather, price, promotions and new listings do not account for it. I would not approve this forecast until we know.', ok: false };
    if (!d.length) return { t: 'The forecast is unchanged.', s: 'With your corrections, nothing is left that moves it.', ok: true };
    if (st.id === 'gap' && i0(st)) return i0(st);
    if (st.id === 'price' && by.price) return { t: 'The forecast is ' + move + ', because of the price rise. I am not sure how large the effect will be.', s: 'I have seen only ' + FX.events('tubs', [1], 'price') + ' price rises here. I would approve this for now, and check it again after one week of sales.', ok: true };
    var main = d[0], second = main.k === 'heat' ? 'mostly because of the heatwave' : main.k === 'closed' ? 'because stores have closed' : main.k === 'gap' ? 'because I carried the recent shortfall forward' : 'mostly because of the ' + LABEL[main.k].toLowerCase();
    return { t: 'The forecast is ' + move + ', ' + second + '. I recommend approving it.', s: x.eur > 0 ? 'That is ' + eur(x.eur) + ' of sales that last week’s plan does not cover.' : 'That is ' + eur(x.eur) + ' of stock we would otherwise make and not sell.', ok: true };
  }
  // stores the planner reported do not account for the whole shortfall, or for too much of it
  function i0(st) {
    if (!st.inp.closed) return null; var x = calc(st), g = Math.round(-gapInfo().pct), h = Math.abs(x.drivers.filter(function (d) { return d.k === 'closed'; })[0].show); if (Math.abs(g - h) <= 5) return null;
    return { t: 'The forecast is now ' + pct(x.show) + ', but closed stores explain ' + h + ' points and sales are ' + g + '% short.', s: h < g ? 'Something else is going on too. I would find out before approving this.' : 'That is more than sales have fallen. Please check the number of stores before approving this.', ok: false };
  }
  // a finished decision is a fact, not advice
  function settled(st) { var h = headline(st); return { t: h.t.replace(/ I (recommend|would) [^.]*\./g, ''), s: h.s.replace(/ ?I would [^.]*\./g, ''), ok: true }; }
  function briefing(states) {
    var o = FX.overnight(), ids = FX.active(), left = ids.filter(function (i) { return !states[i].done; }).length;
    if (!left) return { t: 'All ' + ids.length + ' changes are decided.', s: 'Next, I check whether we can supply the new plan.', o: o, left: 0 };
    return { t: left === ids.length ? left + ' changes need you. Start with the largest.' : left + (left === 1 ? ' change still needs you.' : ' changes still need you.'), o: o, left: left };
  }

  // one line of evidence per driver, always visible
  function line(k, st) {
    var c = FX.CASES[st.id], m = FX.model[c.f];
    if (k === 'heat') return one(degrees(st)) + '° above normal' + (st.inp.heatWeeks < 3 ? ' for ' + weeks(st.inp.heatWeeks) : ' for 3 weeks');
    if (k === 'promo') return 'Runs in ' + num(st.inp.promoStores) + ' of ' + num(tot(st)) + ' stores';
    if (k === 'stores') return num(st.inp.newStores) + ' more stores start selling the range';
    if (k === 'closed') return num(st.inp.closed) + ' of ' + num(tot(st)) + ' stores closed. You told me this';
    if (k === 'price') return 'Price goes up ' + one(st.inp.priceUp) + '%. Only ' + FX.events(c.f, c.cs, 'price') + ' past price rises to learn from';
    return 'The recent shortfall, carried forward. Cause not known to the model';
  }
  // the longer answer to "why"
  function why(k, st) {
    var c = FX.CASES[st.id], m = FX.model[c.f], x = calc(st), d = x.drivers.filter(function (q) { return q.k === k; })[0];
    if (!d) return k === 'gap' && st.id === 'gap' ? 'In the last 3 weeks, sales were ' + gapInfo().weeks.map(function (v) { return Math.round(-v) + '%'; }).join(', ') + ' below what I expected. A normal 3-week miss here is under ' + Math.round(gapInfo().usual) + '%. No driver I know explains it.' : LABEL[k] + ' does not move this forecast.';
    var span = 'I expect between ' + rng(d) + ' points.';
    if (k === 'heat') { var hw = FX.hotWeeks(c.f, c.cs, degrees(st) * st.inp.heatWeeks / 3).map(function (e) { return e.scaled; }).sort(function (a, b) { return a - b; }), n = FX.avgTemp(c.cs, true);
      return 'The weather forecast is ' + Math.round(n + degrees(st)) + '°, against a normal ' + Math.round(n) + '°. I found ' + hw.length + ' unusually hot weeks in 3 years of sales. After taking out promotions, price and season, heat like this moved sales by ' + pct(hw[1]) + ' to ' + pct(hw[hw.length - 2]) + ' in most of them. Across all weeks, each extra degree brought about ' + one((Math.exp(m.eff.temp) - 1) * 100) + '% more sales, which gives ' + pts(d.show) + ' here. ' + span; }
    if (k === 'promo') return 'The promotion runs in ' + num(st.inp.promoStores) + ' of ' + num(tot(st)) + ' stores. Past promotions raised sales by about ' + Math.round((Math.exp(m.eff.promo) - 1) * 100) + '% in the stores that ran them. Spread over all stores, that gives ' + pts(d.show) + '. ' + span;
    if (k === 'stores') return num(st.inp.newStores) + ' more stores start selling the range, which is ' + one(st.inp.newStores / tot(st) * 100) + '% more stores. In past data, 10% more stores brought about ' + Math.round((Math.pow(1.1, m.eff.stores) - 1) * 100) + '% more sales. That gives ' + pts(d.show) + '.';
    if (k === 'closed') return 'You told me ' + num(st.inp.closed) + ' of ' + num(tot(st)) + ' stores closed. In past data, losing stores cost a little less than their share of sales, because some shoppers buy elsewhere. That gives ' + pts(d.show) + '.';
    if (k === 'price') return 'The price goes up ' + one(st.inp.priceUp) + '%. I have only ' + FX.events(c.f, c.cs, 'price') + ' past price rises here, all small. They suggest ' + pts(d.show) + ' fewer, but it could be anywhere between ' + rng(d) + '. That is why my confidence is low.';
    return 'This is the shortfall of the last 3 weeks, carried forward. I can measure it, but I cannot explain it from the data.';
  }
  function rng(d) { var a = Math.abs(d.lo), b = Math.abs(d.hi), same = d.lo * d.hi > 0; if (!same) return pct(d.lo).replace('%', '') + ' to ' + pct(d.hi).replace('%', ''); return Math.round(Math.min(a, b)) + ' and ' + Math.round(Math.max(a, b)); }

  // ---------- understanding a message: turns words into one action ----------
  var WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, 'a hundred': 100, 'one hundred': 100 };
  function parse(raw, st) {
    var t = ' ' + raw.toLowerCase().replace(/[’`]/g, '\'').replace(/[−–]/g, '-').replace(/(\d),(\d{3})/g, '$1$2').replace(/per ?cent|pct/g, '%') + ' ';
    Object.keys(WORDS).sort(function (a, b) { return b.length - a.length; }).forEach(function (w) { t = t.replace(new RegExp('\\b' + w + '\\b(?=\\s*(week|store|shop|degree|%|point))', 'g'), WORDS[w]); });
    var id = st.id, n, q = /\b(why|how come|how do you know|how sure|explain|evidence|what drives|reason for|show me)\b/.test(t) || (/\?\s*$/.test(t) && !/\d/.test(t) && !/\b(can|could|should) (we|i|you)\b/.test(t));
    var about = /heat|hot|weather|temperature|degree|°|warm|cool|sun/.test(t) ? 'heat' : /promo|offer|discount/.test(t) ? 'promo' : /listing|new (store|shop)/.test(t) ? 'stores' : /price|pricing/.test(t) ? 'price' : /clos|shut/.test(t) ? 'closed' : /unexplained|shortfall|below forecast|gap/.test(t) ? 'gap' : '';
    if (/^\s*(yes,? )?(approve|approved|looks good|agreed?|i agree|ok|okay|go ahead)( it| this| that)?[.!]?\s*$/.test(t)) return { a: 'approve' };
    if (/^\s*(reject|keep (the )?(last|old) forecast)( it| this)?[.!]?\s*$/.test(t)) return { a: 'reject' };
    if (/\b(undo|start over|reset)\b/.test(t)) return { a: 'reset' };
    if (/don'?t know|no idea|not sure why|do not know|no clue/.test(t)) return { a: 'unknown' };
    if (q && /\bi'?d |\bi would |cut|change|set |make it/.test(t) === false) return { a: 'why', k: about };
    if (st.wait === 'reason' && raw.trim() && !/^\s*(make it |use )?[+-]?\s?\d+\s*%?\s*$/.test(t)) return { a: 'reason', v: raw.trim() };
    // shops
    var share = t.match(/(\d+(?:\.\d+)?)\s*% of (?:the |our |its |their |all )?(?:stores?|shops?|outlets?)/), cut = t.replace(/(?:of|out of) (?:the |our |its |their |all )?(?:\d+ )(?=stores?|shops?|outlets?|\s|[.,!])/, 'of all ');
    var shops = share ? Math.round(share[1] * tot(st) / 100) : (n = cut.match(/(\d+)\s*(?:[a-z']+\s+){0,3}?(?:stores?|shops?|outlets?)/) || cut.match(/(?:stores?|shops?|outlets?)[^\d%]{0,24}(\d+)(?!\s*(?:%|week|degree|°|\d))/)) ? +n[1] : null;
    if (/clos|shut/.test(t) && !/promo/.test(t)) return shops === null ? { a: 'howmany' } : { a: 'closed', v: shops };
    if (/promo|offer/.test(t) && /cancel|not happen|won'?t happen|no longer|called off|no promo|dropped/.test(t)) return { a: 'promo', v: 0 };
    if (shops !== null) return /new|listing/.test(t) && !/promo/.test(t) ? { a: 'stores', v: shops } : id === 'gap' ? { a: 'closed', v: shops } : { a: 'promo', v: shops };
    // weather
    if (/(no|cancel|won'?t be a|not be a)\s*(heat ?wave|hot weather)|heat ?wave (is |was )?(cancel|over|not coming|won'?t)/.test(t)) return { a: 'temp', v: 0 };
    if ((n = t.match(/(\d+(?:\.\d+)?)\s*(?:°|degrees?|deg|celsius|c\b)/))) {
      var base = FX.avgTemp(FX.CASES[id].cs, true), v = +n[1];
      if (/cooler|colder|lower|less|below the forecast/.test(t) && v < 15) return { a: 'temp', v: degrees(st) - v }; if (/hotter|warmer|higher|more/.test(t) && v < 15) return { a: 'temp', v: degrees(st) + v };
      return { a: 'temp', v: v < 15 ? v : v - base, abs: v };
    }
    if ((n = t.match(/(\d+)\s*weeks?/)) && about === 'heat') return { a: 'weeks', v: +n[1] };
    // price, then a number for the forecast itself
    n = t.match(/([+-]?\s?\d+(?:\.\d+)?)/); var v2 = n ? parseFloat(n[1].replace(/\s/g, '')) : null;
    if (v2 !== null && id === 'price' && /price/.test(t) && !/forecast|sales|volume|demand/.test(t)) return { a: 'price', v: Math.abs(v2) * (/cut|down|lower/.test(t) && !/only|instead/.test(t) ? -1 : 1) };
    if (v2 !== null) {
      var cur = now(st), neg = n[1].trim().charAt(0) === '-', plus = n[1].trim().charAt(0) === '+';
      if (/\bby (about |around |another )?[+-]?\d|\b(add|plus|another|extra)\b|\d\s*(%|points?)?\s*(more|higher|less|lower)\b|\b(take|knock)\b.*\boff\b/.test(t) && !/\bto (about |around )?[+-]?\d/.test(t)) return { a: 'target', v: cur + (/cut|reduce|lower|less|down|drop|off|decrease/.test(t) ? -1 : 1) * Math.abs(v2), about: about };
      if (!neg && !plus && (/\b(fall|drop|down|decline|decrease)\b/.test(t) || (cur < 0 && !/\b(up|rise|increase|growth)\b/.test(t)))) v2 = -v2;
      return { a: 'target', v: v2, about: about };
    }
    if (/\bhalf|halve\b/.test(t)) return { a: 'target', v: Math.round(now(st) / 2), about: about };
    if (id === 'gap' && !solved(st) && raw.trim().length > 8 && !/^\s*(hi|hello|hey|what|who|can|could|test|thanks|thank)\b/.test(t)) return { a: 'cause', v: raw.trim() };
    if (q) return { a: 'why', k: about };
    return { a: 'none' };
  }

  // ---------- acting on it ----------
  function respond(act, st) {
    var c = FX.CASES[st.id], was = calc(st).show, i = st.inp, x, out = { text: '', buttons: [] }, a = act.a, v = act.v;
    function moved(fact) { st.manual = null; st.reason = ''; st.wait = ''; if (fact) st.facts.push(fact); x = calc(st); return x.show === was ? 'The forecast stays at ' + pct(x.show) + '.' : 'The forecast moves from ' + pct(was) + ' to ' + pct(x.show) + '.'; }
    function undo(k, old) { out.buttons.push({ t: 'Undo', do: { a: 'undo', k: k, v: old } }); }
    var bad = typeof v === 'number' && !isFinite(v);
    if (bad) a = 'none';

    if (a === 'why') { if (!act.k) { act.k = st.id === 'gap' && !solved(st) ? 'gap' : (calc(st).drivers[0] || { k: 'heat' }).k; } out.text = why(act.k, st); out.open = act.k; }
    else if (a === 'promo' || a === 'stores') {
      var key = a === 'promo' ? 'promoStores' : 'newStores', old = i[key], lab = a === 'promo' ? 'promotion' : 'new listings';
      if (v < 0 || v > tot(st)) out.text = 'There are ' + num(tot(st)) + ' stores here, so I cannot use ' + num(v) + '. How many run the ' + lab + '?';
      else if (v === old) out.text = 'That is what I already have: ' + num(v) + ' stores.';
      else { i[key] = v; var m1 = moved((a === 'promo' ? 'The promotion runs in ' : 'New listings: ') + num(v) + ' stores, not ' + num(old)); out.text = 'Thank you, I did not know that. ' + (a === 'promo' ? (v ? 'With the promotion in ' + num(v) + ' stores and not ' + num(old) + ', it adds ' + pts(drv('promo')) + '. ' : 'Without the promotion, those points go. ') : '') + m1 + (x.show ? ' I recommend approving the new number.' : ''); undo(key, old); }
    }
    else if (a === 'closed') {
      if (v < 0 || v >= tot(st) * .95) out.text = 'There are ' + num(tot(st)) + ' stores here, so I cannot use ' + num(v) + '. How many closed?';
      else if (!v) out.text = 'Then closures do not explain it. Is there another reason?';
      else { var oc = i.closed, og = i.gap; i.closed = v; i.gap = 0; var m2 = moved(num(v) + ' stores closed. This was not in the data'); out.text = 'Thank you, that is not in my data. ' + num(v) + ' closed stores would take off about ' + pts(drv('closed')) + '. ';
        if (st.id === 'gap') { var g = Math.round(-gapInfo().pct), h = Math.abs(Math.round(drv('closed'))); out.text += Math.abs(g - h) <= 5 ? 'That matches the ' + g + '% shortfall I could not explain. ' : h < g ? 'That explains part of the ' + g + '% shortfall, but not all of it. ' : 'That is more than the ' + g + '% shortfall I see in sales, so please check the number of stores. '; }
        out.text += m2; out.buttons.push({ t: 'Undo', do: { a: 'undo2', c: oc, g: og } }); }
    }
    else if (a === 'howmany') out.text = 'How many stores closed? There are ' + num(tot(st)) + ' in total.';
    else if (a === 'unknown') {
      if (st.id !== 'gap' || solved(st)) out.text = 'That is fine. My forecast stands at ' + pct(was) + ' unless you tell me something new.';
      else { i.gap = gapInfo().log; out.text = 'Then I would not assume it goes away. I have carried the recent shortfall forward. ' + moved('Cause of the shortfall not known. To be followed up') + ' Please ask the sales team, because I cannot tell whether it is temporary.'; undo('gap', 0); }
    }
    else if (a === 'cause') { i.gap = gapInfo().log; out.text = 'I have saved that reason. I have no past data on it, so I cannot measure it separately. I have carried the recent shortfall forward. ' + moved('Reason for the shortfall: ' + v); undo('gap', 0); }
    else if (a === 'temp') {
      var avg = FX.avgTemp(c.cs), of = i.heat;
      if (v < -8 || v > 9) out.text = 'That is far outside anything I have seen for this time of year. Please check the temperature.';
      else { var most = 0; FX.evidence(c.f, c.cs, 'temp').forEach(function (e) { most = Math.max(most, e.x); }); i.heat = Math.abs(v) < .05 ? 0 : v / avg; out.text = 'I have set the weather to ' + (i.heat ? one(Math.abs(v)) + '° ' + (v > 0 ? 'above' : 'below') + ' normal' : 'normal') + '. ' + moved('Weather: ' + (i.heat ? one(Math.abs(v)) + '° ' + (v > 0 ? 'above' : 'below') + ' normal' : 'normal') + ', set by you') + (v > most ? ' Be careful: this is hotter than any week I have learned from.' : ''); undo('heat', of); }
    }
    else if (a === 'weeks') { var ow = i.heatWeeks; if (v > 3) out.text = 'This forecast covers the next 3 weeks, and I already have heat in ' + (ow === 3 ? 'all of them' : weeks(ow)) + '.'; else if (v === ow) out.text = 'That is what I already have: ' + weeks(v) + ' of heat.'; else { i.heatWeeks = v; out.text = 'I have set the heatwave to last ' + weeks(v) + '. ' + moved('The heatwave lasts ' + weeks(v) + ', not ' + ow); undo('heatWeeks', ow); } }
    else if (a === 'price') { var op = i.priceUp; if (Math.abs(v) > 30) out.text = 'A price change of ' + one(v) + '% is far outside anything I have seen. Please check it.'; else if (v === op) out.text = 'That is what I already have: ' + one(v) + '%.'; else { i.priceUp = v; out.text = 'I have set the price change to ' + (v > 0 ? '+' : '') + one(v) + '%. ' + moved('Price change is ' + one(v) + '%, not ' + one(op) + '%') + ' My confidence is still low.'; undo('priceUp', op); } }
    else if (a === 'target') {
      v = Math.round(v); if (v < -90 || v > 200) { out.text = 'A forecast change of ' + pct(v) + ' looks like a typing mistake. Which number did you mean?'; return out; }
      st.manual = null; var r = FX.challenge(st.id, i, v), mn = r.main, lab2 = mn ? LABEL[mn.k].toLowerCase() : ''; out.verdict = r.verdict;
      if (st.id === 'gap' && !solved(st)) { out.text = 'I cannot argue with ' + pct(v) + ', because I do not know why sales fell. What makes you choose it? If you know the reason, tell me and I will work out the number.'; out.buttons.push({ t: 'Use ' + pct(v), do: { a: 'use', v: v } }); return out; }
      if (r.verdict === 'agree') { out.text = 'That is my number too. You can approve it.'; return out; }
      var rec = r.record, hist = rec.n >= 10 ? ' ' + (r.up ? 'Raising' : 'Cutting') + ' the forecast ' + (st.id === 'heat' && i.heat ? 'in hot weeks ' : '') + 'made it worse in ' + rec.worse + ' of ' + rec.n + ' past cases.' : '';
      if (mn && mn.k === 'heat') {
        var need = Math.round(r.need), head = need > 0 ? 'would only be right if heat added about ' + pts(need) + ', not ' + Math.abs(mn.show) : need === 0 ? 'would only be right if heat added nothing, not ' + pts(mn.show) : 'would only be right if heat reduced sales';
        if (r.up) head = 'would need heat to add about ' + pts(need) + ', not ' + Math.abs(mn.show);
        if (r.verdict === 'challenge') out.text = 'I would not. ' + pct(v) + ' ' + head + '. ' + (r.like ? 'Only ' + r.like + ' of ' + r.hot : 'None of the ' + r.hot) + ' past hot weeks ' + (r.up ? 'were that strong.' : 'were that weak.') + hist + (r.up && act.about === 'heat' ? ' The forecast already includes the heat.' : '') + ' Do you know something I do not?';
        else out.text = 'It is possible. ' + pct(v) + ' ' + head + '. That happened in ' + r.like + ' of ' + r.hot + ' past hot weeks. I still think ' + pct(r.now) + ' is more likely.' + (r.verdict === 'possible' && !r.up ? ' If you have a reason, such as a smaller promotion, tell me and I will work it out.' : '');
      } else if (mn) {
        var fit = r.need * mn.show > 0 ? 'the ' + lab2 + ' to ' + (r.need < 0 ? 'take off' : 'add') + ' about ' + pts(r.need) + ', not ' + Math.abs(mn.show) : 'the ' + lab2 + ' to have the opposite effect', nv = mn.k === 'closed' || mn.k === 'gap';
        out.text = r.verdict === 'possible' ? 'It is possible. ' + pct(v) + ' would need ' + fit + ', and that is inside my range. ' + (mn.sure === 'Low' ? 'I have little to go on here, so your judgement counts.' : '') : 'I would not. ' + pct(v) + ' would need ' + fit + '. ' + (nv ? 'That does not fit what you told me.' : 'That is outside anything I have seen, even though my confidence is low.') + hist + ' Do you know something I do not?';
        if (r.verdict === 'ask') out.text = 'I cannot argue with ' + pct(v) + ', because I do not know the cause. If you use it, please add a reason.';
      } else out.text = 'I see no reason for ' + pct(v) + ' in the data. Do you know something I do not?';
      out.buttons.push({ t: r.verdict === 'challenge' ? 'Use ' + pct(v) + ' anyway' : 'Use ' + pct(v), do: { a: 'use', v: v } }, { t: 'Keep ' + pct(r.now), do: { a: 'keep' } });
    }
    else if (a === 'use') { st.manual = v; st.reason = ''; st.wait = 'reason'; out.text = 'Your number is set: ' + pct(v) + '. What is the reason? I need one before you can approve it.'; }
    else if (a === 'keep') { st.manual = null; st.wait = ''; out.text = 'Good. The forecast stays at ' + pct(calc(st).show) + '.'; }
    else if (a === 'reason') { st.reason = v; st.wait = ''; out.text = 'Saved. You can approve ' + pct(now(st)) + ' now.'; }
    else if (a === 'undo') { i[act.k] = v; st.facts.pop(); out.text = 'Undone. ' + 'The forecast is ' + pct(calc(st).show) + ' again.'; }
    else if (a === 'undo2') { i.closed = act.c; i.gap = act.g; st.facts.pop(); out.text = 'Undone. The forecast is ' + pct(calc(st).show) + ' again.'; }
    else if (a === 'reset') { var f = fresh(st.id); st.inp = f.inp; st.manual = null; st.reason = ''; st.facts = []; st.wait = ''; out.text = 'I have gone back to my original forecast: ' + pct(calc(st).show) + '.'; }
    else if (a === 'answer') out.text = v;
    else out.text = 'I did not understand that. You can give me a number (“' + EX[st.id][0] + '”), a fact (“' + EX[st.id][1] + '”), or ask why.';
    function drv(k) { var q = calc(st).drivers.filter(function (e) { return e.k === k; })[0]; return q ? q.show : 0; }
    return out;
  }
  var EX = {
    heat: ['I’d cut it to 8%', 'The promotion is only in 50 stores', 'Why does heat add 11 points?'],
    price: ['I’d say −4%', 'The price goes up only 3%', 'How sure are you?'],
    gap: ['26 of the stores have closed', 'I don’t know why', 'A competitor ran a big promotion']
  };

  // ---------- optional live language model. It reads the message; the model above still does the maths ----------
  var MODEL = 'claude-opus-5-6', ACTS = ['target', 'promo', 'stores', 'closed', 'temp', 'weeks', 'price', 'unknown', 'cause', 'reason', 'why', 'answer'];
  var SCHEMA = { type: 'object', additionalProperties: false, required: ['action', 'value', 'driver', 'text'], properties: { action: { type: 'string', enum: ACTS }, value: { type: 'number' }, driver: { type: 'string', enum: ['none', 'heat', 'promo', 'stores', 'price', 'closed', 'gap'] }, text: { type: 'string' } } };
  var SYSTEM = 'You read messages from a demand planner about one sales forecast and turn each into exactly one action. A separate forecast model does all arithmetic; you never calculate. Actions: target = the planner proposes a forecast change, value is that change in percent (negative for a fall); promo = number of stores running the promotion; stores = number of new stores selling the range; closed = number of stores closed; temp = degrees above normal; weeks = weeks the heat lasts; price = price change in percent; unknown = the planner does not know the cause; cause = the planner gives a cause for lower sales with no usable number, put it in text; reason = the planner gives a reason for their own number, put it in text; why = the planner asks for the evidence behind one driver, set driver; answer = anything else, put a reply of at most three short plain sentences in text. In text use only numbers that appear in the data, never invent one, and say so if the data does not answer. Use value 0, driver none and text empty when they do not apply.';
  function facts(st) {
    var c = FX.CASES[st.id], x = calc(st);
    return { forecast: name(st.id), covers: 'next 3 weeks', change_percent: x.show, planner_number: st.manual, waiting_for_reason: st.wait === 'reason', drivers: x.drivers.map(function (d) { return { driver: d.k, points: d.show, confidence: d.sure, evidence: line(d.k, st), detail: why(d.k, st) }; }), total_shops: tot(st), normal_temperature: Math.round(FX.avgTemp(c.cs, true)), degrees_above_normal: +degrees(st).toFixed(1), sales_change_eur: eur(x.eur), recent_shortfall: st.id === 'gap' ? why('gap', st) : 'none', told_by_planner: st.facts };
  }
  // a reply may only use numbers that are in the data or in the planner's own message
  function grounded(text, data, q) { var ok = (JSON.stringify(data) + ' ' + q).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []; return (text.replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []).every(function (n) { return ok.indexOf(n) >= 0; }); }
  function problem(status, detail) { if (/credit|billing/i.test(detail)) return 'the account has no credit left'; return { 401: 'the API key was not accepted', 403: 'this key is not allowed to do that', 404: 'this key cannot use the model ' + MODEL, 429: 'the rate or spending limit was reached', 529: 'the service is busy' }[status] || 'the service returned status ' + status; }
  function cleanKey(v) { return v.replace(/[^\x21-\x7e]/g, '').replace(/^["'`]+|["'`,;]+$/g, '').replace(/^(ANTHROPIC_API_KEY=|Bearer)["']?/i, ''); }
  function live(q, st, key, plain) {
    var data = facts(st), h = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    var body = { model: MODEL, max_tokens: 4000, output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } }, system: SYSTEM, messages: [{ role: 'user', content: 'Forecast data:\n' + JSON.stringify(data) + '\n\nPlanner: ' + q }] };
    if (!plain) { h['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
    var stop = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = stop && setTimeout(function () { stop.abort(); }, 30000);
    return root.fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: h, body: JSON.stringify(body), signal: stop ? stop.signal : undefined }).then(function (res) {
      if (res.status === 400 && !plain) return live(q, st, key, true);
      return res.json().catch(function () { return {}; }).then(function (m) {
        if (!res.ok) throw new Error(problem(res.status, String((m.error && m.error.message) || '')));
        if (m.stop_reason !== 'end_turn') throw new Error('the model did not finish its answer');
        var o; try { o = JSON.parse((m.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('')); } catch (e) { throw new Error('the answer could not be read'); }
        if (ACTS.indexOf(o.action) < 0 || typeof o.value !== 'number' || !isFinite(o.value)) throw new Error('the answer could not be read');
        if (o.action === 'answer') return { a: 'answer', v: grounded(o.text, data, q) && o.text ? o.text : 'I cannot answer that from the data I have.' };
        if (o.action === 'why') return { a: 'why', k: o.driver === 'none' ? '' : o.driver };
        if (o.action === 'cause' && (st.id !== 'gap' || solved(st))) return { a: 'none' };
        if (o.action === 'cause' || o.action === 'reason') return { a: o.action, v: q.trim() };
        return { a: o.action, v: ['promo', 'stores', 'closed', 'weeks'].indexOf(o.action) >= 0 ? Math.round(o.value) : o.value };
      });
    }).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e.name === 'AbortError' ? new Error('no answer after 30 seconds') : e instanceof TypeError ? new Error('the service could not be reached') : e; });
  }

  // the Copilot's free questions: plain text, from the facts given, and no number that is not in them
  function chat(q, data, key, plain) {
    var h = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
    var body = { model: MODEL, max_tokens: 4000, output_config: { effort: 'low' }, system: 'You are the Copilot of OnePlan, a sales and operations planning tool. Answer in at most five short lines of plain text, without markdown, using only the facts given. Never invent or calculate a number. If the facts do not answer the question, say so.', messages: [{ role: 'user', content: 'Facts:\n' + JSON.stringify(data) + '\n\nQuestion: ' + q }] };
    if (!plain) { h['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
    return Promise.race([root.fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: h, body: JSON.stringify(body) }), new Promise(function (_, no) { setTimeout(function () { no(new Error('no answer after 30 seconds')); }, 30000); })]).then(function (res) {
      if (res.status === 400 && !plain) return chat(q, data, key, true);
      return res.json().catch(function () { return {}; }).then(function (m) { if (!res.ok) throw new Error(problem(res.status, String((m.error && m.error.message) || ''))); if (m.stop_reason !== 'end_turn') throw new Error('the model did not finish its answer'); var t = (m.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n').trim(); return t && grounded(t, data, q) ? t : 'I cannot answer that from the data I have.'; });
    }, function (e) { throw e instanceof TypeError ? new Error('the service could not be reached') : e; });
  }

  root.AI = { fresh: fresh, calc: calc, now: now, name: name, headline: headline, settled: settled, briefing: briefing, line: line, why: why, parse: parse, respond: respond, EX: EX, LABEL: LABEL, pct: pct, eur: eur, num: num, one: one, live: live, chat: chat, grounded: grounded, cleanKey: cleanKey, solved: solved, degrees: degrees, gapInfo: gapInfo, facts: facts, MODEL: MODEL };
  if (typeof module !== 'undefined') module.exports = root.AI;
})(typeof window !== 'undefined' ? window : globalThis);
