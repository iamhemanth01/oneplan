/* Tests the optional live key with simulated service replies. No real key or network is used. Run: node check-live.js */
require('./model.js'); var AI = require('./ai.js'), bad = 0, n = 0, sent = [];
function ok(t, c, x) { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + t + (x ? '  (' + x + ')' : '')); }
function reply(status, body) { return Promise.resolve({ ok: status === 200, status: status, json: function () { return Promise.resolve(body); } }); }
function msg(o, stop) { return { stop_reason: stop || 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }] }; }
function act(a, v, d, t) { return { action: a, value: v || 0, driver: d || 'none', text: t || '' }; }
function ask(q, id, answers) { var i = 0; globalThis.fetch = function (u, o) { sent.push({ u: u, o: o }); var a = answers[Math.min(i++, answers.length - 1)]; return a instanceof Error ? Promise.reject(a) : reply(a[0], a[1]); }; return AI.live(q, AI.fresh(id), 'test-key').then(function (r) { return { r: r }; }, function (e) { return { e: e.message }; }); }
(async function () {
  var x = await ask('The retailer halved its plans', 'heat', [[200, msg(act('promo', 55))]]); ok('Reads other wording as an action', x.r.a === 'promo' && x.r.v === 55);
  var b = JSON.parse(sent[0].o.body); ok('Key goes in a header, never in the address or the message', sent[0].o.headers['x-api-key'] === 'test-key' && sent[0].u.indexOf('test-key') < 0 && sent[0].o.body.indexOf('test-key') < 0);
  ok('Uses the current model and a fixed answer format', b.model === 'claude-opus-5-6' && b.output_config.format.type === 'json_schema' && !b.temperature && !b.thinking);
  x = await ask('Is this big?', 'heat', [[200, msg(act('answer', 0, 'none', 'Heat adds 11 of the 18 points.'))]]); ok('An answer with known numbers is shown', /11 of the 18/.test(x.r.v));
  x = await ask('Is this big?', 'heat', [[200, msg(act('answer', 0, 'none', 'Sales will rise 73%.'))]]); ok('An answer with an invented number is replaced', !/73/.test(x.r.v), x.r.v);
  x = await ask('hm', 'heat', [[400, {}], [200, msg(act('why', 0, 'heat'))]]); ok('Retries without fallbacks', x.r.a === 'why' && x.r.k === 'heat' && !JSON.parse(sent[sent.length - 1].o.body).fallbacks);
  x = await ask('hm', 'heat', [[401, { error: { message: 'invalid x-api-key' } }]]); ok('Bad key is explained', /not accepted/.test(x.e), x.e);
  x = await ask('hm', 'heat', [[400, { error: { message: 'Your credit balance is too low' } }]]); ok('No credit is explained', /credit/.test(x.e), x.e);
  x = await ask('hm', 'heat', [[200, msg('', 'refusal')]]); ok('A refusal is handled', !!x.e); x = await ask('hm', 'heat', [[200, msg('{"action":', 'end_turn')]]); ok('Broken output is handled', /could not be read/.test(x.e));
  x = await ask('hm', 'heat', [[200, msg({ action: 'delete', value: 1, driver: 'none', text: '' })]]); ok('An unknown action is refused', !!x.e); x = await ask('hm', 'heat', [new TypeError('Failed to fetch')]); ok('No internet is explained', /could not be reached/.test(x.e), x.e);
  var talk = function (a, facts) { globalThis.fetch = function (u, o) { sent.push({ u: u, o: o }); return a instanceof Error ? Promise.reject(a) : reply(a[0], a[1]); }; return AI.chat('How much?', facts, 'test-key').then(function (r) { return r; }, function (e) { return 'ERR ' + e.message; }); };
  ok('Copilot: an answer from the facts is shown', (await talk([200, msg('Stock is 180,000 units.')], { s: '180,000 units' })) === 'Stock is 180,000 units.'); ok('Copilot: an invented number is replaced', !/999/.test(await talk([200, msg('Stock is 999 units.')], { s: 1 }))); ok('Copilot: a bad key is explained', /not accepted/.test(await talk([401, {}], {}))); ok('Copilot: no internet is explained', /could not be reached/.test(await talk(new TypeError('x'), {})));
  console.log('\n' + (bad ? bad + ' of ' + n + ' FAILED' : 'All ' + n + ' checks passed')); if (bad) process.exitCode = 1;
})();
