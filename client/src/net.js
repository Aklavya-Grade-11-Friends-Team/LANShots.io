// WebSocket link to the host. On the LAN the page is http and the link ws://; through the online address both are encrypted (https, wss://).
export function connect(name, skin, onMsg) {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`); let on = true; // on = false: we left, ignore everything that still arrives
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, skin }));
  // hb = "are you still there?" from the online version (cloud/worker.js)
  ws.onmessage = e => { if (e.data === '{"t":"hb"}') return ws.readyState === 1 && ws.send(e.data); if (on) onMsg(JSON.parse(e.data)); };
  ws.onclose = () => { if (on) { on = false; onMsg({ t: 'closed' }); } };
  return { close: () => { on = false; ws.close(); }, send: o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); } };
}
