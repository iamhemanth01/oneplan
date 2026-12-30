/* Connected systems (MCP): the list, its state and its table. It makes no network calls and holds no passwords or keys. */
(function (root) {
  var L = [], made = 0;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function start(list) { L = list.map(function (x) { var o = {}; for (var k in x) o[k] = x[k]; o.access = o.access || 'read'; o.busy = false; o.at = o.on ? '06:00' : ''; return o; }); START = JSON.stringify(L); } var START = '[]';
  function get(id) { return L.filter(function (x) { return x.id === id; })[0]; }
  function on(id) { var x = get(id); return !!(x && x.on); }
  function now() { return new Date().toTimeString().slice(0, 5); }
  function set(id, v) { var x = get(id); if (!x || x.custom && v) return; x.on = v; x.busy = false; x.at = v ? now() : ''; }
  // an own server needs a name and a secure address; it then waits for its sign-in
  function add(name, url) {
    name = String(name || '').trim(); url = String(url || '').trim(); if (name.length < 2) return 'Please enter a name.'; if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/[^\s]*)?$/i.test(url)) return 'Please enter an address that starts with https://.'; if (/[?&@]/.test(url)) return 'Leave out passwords, keys and anything after a question mark.';
    if (L.some(function (x) { return x.n.toLowerCase() === name.toLowerCase(); })) return 'There is already a system with that name.'; made++; L.push({ id: 'own' + made, n: name, eg: url, gives: 'Set by your own server', tools: ['Listed after sign-in'], access: 'read', on: false, busy: false, at: '', custom: true }); return '';
  }
  function remove(id) { L = L.filter(function (x) { return !(x.id === id && x.custom); }); }
  function reset() { L = JSON.parse(START); }
  // f: { name, url, msg } - what is typed in the form; adm: may change it
  function html(adm, f) {
    var n = L.filter(function (x) { return x.on; }).length;
    return '<div class="chead"><div><h2>Connected systems (MCP)</h2><p class="mut">' + n + ' of ' + L.length + ' connected · ' + (adm ? 'connect a system and the agents and the Copilot can read from it' : 'only the Administrator can change this') + '</p></div></div><div class="scrollx"><table class="grid mcp"><thead><tr><th>System</th><th>What it gives</th><th>Tools</th><th>Access</th><th>Status</th><th></th></tr></thead><tbody>' + L.map(function (x) {
      return '<tr><td><b>' + esc(x.n) + '</b><div class="mut">' + esc(x.eg) + '</div></td><td>' + esc(x.gives) + '</td><td class="mut">' + x.tools.map(esc).join(', ') + '</td><td><select data-mx="' + x.id + '" aria-label="Access for ' + esc(x.n) + '"' + (adm ? '' : ' disabled') + '><option value="read"' + (x.access === 'read' ? ' selected' : '') + '>Read only</option><option value="ask"' + (x.access === 'ask' ? ' selected' : '') + '>Read, and write after approval</option></select></td><td>' + (x.busy ? '<span class="dots">Connecting…</span>' : x.on ? '<span class="pill ok healthy">Connected</span><div class="mut">Last read ' + x.at + '</div>' : x.custom ? '<span class="pill warn sev-medium">Sign-in needed</span>' : '<span class="pill grey">Not connected</span>') + '</td><td class="mbtn">' +
        (x.custom ? '<button type="button" class="ghost small" data-mr="' + x.id + '"' + (adm ? '' : ' disabled') + '>Remove</button>' : x.on ? '<button type="button" class="ghost small" data-mt="' + x.id + '"' + (adm ? '' : ' disabled') + '>Read now</button> <button type="button" class="ghost small" data-md="' + x.id + '"' + (adm ? '' : ' disabled') + '>Disconnect</button>' : '<button type="button" class="primary small" data-mc="' + x.id + '"' + (adm && !x.busy ? '' : ' disabled') + '>Connect</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (adm ? '<h3>Add another MCP server</h3><form id="mform" class="mform"><input type="text" id="mname" maxlength="40" autocomplete="off" placeholder="Name, such as Warehouse system" aria-label="Name of the server" value="' + esc(f.name || '') + '"><input type="text" id="murl" maxlength="200" autocomplete="off" spellcheck="false" placeholder="https://mcp.example.com" aria-label="Address of the server" value="' + esc(f.url || '') + '"><button class="ghost">Add</button></form><p class="' + (f.bad ? 'neg' : 'mut') + '" role="status">' + esc(f.msg || 'Sign-in happens in that system. Passwords and keys are never entered here.') + '</p>' : '') +
      '<h3>How it works</h3><ul><li>MCP is a common way for AI to read from other systems, so each one is connected once.</li><li>Systems are read only unless you allow writing, and then a person approves every change.</li><li>When the Copilot uses a system, it names it in the answer.</li></ul>';
  }
  root.MCP = { start: start, list: function () { return L; }, get: get, on: on, set: set, add: add, remove: remove, reset: reset, html: html, now: now };
  if (typeof module !== 'undefined') module.exports = root.MCP;
})(typeof window !== 'undefined' ? window : globalThis);
