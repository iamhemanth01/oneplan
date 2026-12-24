/* OnePlan: the agent team. Who they are, what each is doing now, and the activity log.
   The figures come from model.js and plan.js; nothing here calculates a forecast. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), P = root.PLAN || require('./plan.js');

  // in the order the work flows. "you" is the planner: the only one who decides
  var TEAM = [
    { id: 'analyst', n: 'Change Analyst', step: 'check', job: 'Finds what changed', when: 'Every night',
      reads: 'Sales, weather, promotions, prices and store lists', does: ['Compares every new forecast with last week’s', 'Sorts them, largest change first', 'Leaves small changes alone'], gives: 'A short list of the changes that need you', stops: 'It never changes a forecast. It only points.' },
    { id: 'explainer', n: 'Forecast Explainer', step: 'review', job: 'Shows why it changed', when: 'For each change on the list',
      reads: '3 years of weekly sales, and the forecast model', does: ['Splits the change into its causes, such as heat or a promotion', 'Shows the past weeks behind each cause', 'Says how sure it is'], gives: 'The reasons, in plain words, that add up to the change', stops: 'When it cannot explain something, it asks you.' },
    { id: 'challenger', n: 'Override Challenger', step: 'review', job: 'Tests your number', when: 'When you suggest a different number',
      reads: 'Past weeks like this one, and past changes made by planners', does: ['Works out what would have to be true for your number', 'Checks how often that has happened', 'Agrees, or tells you why not'], gives: 'A straight answer: agree, possible, or I would not', stops: 'It cannot block you. You can still use your number, with a reason.' },
    { id: 'you', n: 'You, the planner', step: 'review', job: 'Decide', when: 'Once per change',
      reads: 'What the agents found, and what you know from your job', does: ['Approve the forecast', 'Correct a fact or use your own number', 'Reject it and keep last week’s forecast'], gives: 'A decision, with a reason when it is your own number', stops: 'Nothing is final until you decide.' },
    { id: 'sentinel', n: 'Alignment Sentinel', step: 'supply', job: 'Checks the plans fit together', when: 'After every decision',
      reads: 'Your decisions, production, stock and the budget', does: ['Compares demand with what can be made', 'Compares expected sales with the budget', 'Suggests how to close a gap'], gives: 'A warning in week 1, not in week 3', stops: 'It only suggests. The S&OP meeting decides.' },
    { id: 'orchestrator', n: 'S&OP Orchestrator', step: 'summary', job: 'Writes the summary', when: 'After every decision',
      reads: 'Your decisions and reasons, and the supply and budget check', does: ['Collects the decisions and reasons', 'Lists what the meeting must decide', 'Lists what is still open'], gives: 'One page for the S&OP meeting', stops: 'It sends nothing until you press Send.' }];
  function of(id) { return TEAM.filter(function (a) { return a.id === id; })[0]; }
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); }

  // what each one is doing now. c: { states, picked, sent, challenges }
  function status(c) {
    var ids = FX.active(), open = ids.filter(function (i) { return !c.states[i].done; }), s = P.supply(c.states), n = open.length;
    var asks = ids.indexOf('gap') >= 0 && !c.states.gap.done && !AI.solved(c.states.gap) && c.states.gap.manual === null, gap = s.short ? P.units(s.short) + ' units short' : 'No supply gap';
    return {
      analyst: { t: 'Found ' + many(ids.length, 'change'), s: 'done' },
      explainer: asks ? { t: 'Explained ' + (ids.length - 1) + ', asks you about 1', s: 'wait' } : { t: 'Explained all ' + ids.length, s: 'done' },
      challenger: c.challenges ? { t: 'Challenged ' + many(c.challenges, 'number'), s: 'done' } : { t: 'Ready to test your number', s: 'idle' },
      you: n ? { t: many(n, 'decision') + ' waiting', s: 'wait' } : { t: 'All decided', s: 'done' },
      sentinel: n ? { t: 'Early look: ' + gap.charAt(0).toLowerCase() + gap.slice(1), s: 'idle' } : { t: gap, s: s.short ? 'wait' : 'done' },
      orchestrator: c.sent ? { t: 'Summary sent', s: 'done' } : n ? { t: 'Draft, waiting for you', s: 'idle' } : { t: 'Ready for you to check', s: 'wait' }
    };
  }

  // ---------- activity log ----------
  function short(t) { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > 170 ? t.slice(0, 167).replace(/\s\S*$/, '') + '…' : t; }
  // what was done before the planner arrived
  function overnight(states) {
    var o = P.overnight(), ids = FX.active(), s = P.supply(states), L = [];
    function add(who, t, d) { L.push({ who: who, t: t, d: d, at: 'Overnight' }); }
    add('analyst', 'Compared ' + o.lines + ' forecasts with last week’s', 'Sales, weather, promotions, prices, store lists');
    add('analyst', 'Flagged ' + many(ids.length, 'change') + ' and left ' + o.quiet + ' forecasts as they were', 'Rule: a change of ' + FX.rule.limit + '% or more');
    ids.forEach(function (i) {
      var st = AI.fresh(i), x = AI.calc(st);
      if (i === 'gap') add('explainer', AI.name(i) + ': sales are ' + Math.round(-AI.gapInfo().pct) + '% below forecast and no cause was found. Asked the planner', 'Last 3 weeks of sales');
      else add('explainer', AI.name(i) + ': split ' + AI.pct(x.show) + ' into ' + x.drivers.map(function (d) { return AI.LABEL[d.k].toLowerCase() + ' ' + AI.pct(d.show).replace('%', ''); }).join(', '), '3 years of weekly sales');
    });
    add('sentinel', 'Took an early look at supply: ' + (s.short ? P.units(s.short) + ' units short' : 'no gap') + '. Not final until the planner decides', 'Production, stock, budget');
    add('orchestrator', 'Started a draft of the S&OP summary', 'Forecast changes, supply check');
    return L;
  }
  // what the agents do by themselves after a decision. was: the supply gap before it
  function react(c, was) {
    var s = P.supply(c.states), b = P.budget(c.states, c.picked || s.best), ids = FX.active(), n = ids.filter(function (i) { return c.states[i].done; }).length, moved = Math.abs(s.short - was) >= 1000;
    return [
      { who: 'sentinel', t: 'Rechecked supply: ' + (s.short ? P.units(s.short) + ' units short' : 'no gap') + (moved ? ', was ' + (was ? P.units(was) : 'none') : ', no change') + '. Expected sales are ' + b.word, d: 'Decided forecast, production, stock, budget' },
      { who: 'orchestrator', t: 'Updated the S&OP summary: ' + n + ' of ' + ids.length + ' decided', d: 'Decisions and reasons' }];
  }
  // who answers a message in the chat: numbers go to the Challenger, facts and questions to the Explainer
  function speaker(a) { return ['target', 'use', 'keep', 'reason'].indexOf(a) >= 0 ? 'challenger' : 'explainer'; }

  root.TEAM = { list: TEAM, of: of, status: status, overnight: overnight, react: react, speaker: speaker, short: short };
  if (typeof module !== 'undefined') module.exports = root.TEAM;
})(typeof window !== 'undefined' ? window : globalThis);
