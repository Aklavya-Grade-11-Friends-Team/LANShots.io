// WebSocket link to the host. Plain ws:// because the page is served over http on the LAN.
export function connect(name, onMsg) {
  const ws = new WebSocket(`ws://${location.host}`); let on = true; // on = false: we left, ignore everything that still arrives
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name }));
  ws.onmessage = e => { if (on) onMsg(JSON.parse(e.data)); };
  ws.onclose = () => { if (on) { on = false; onMsg({ t: 'closed' }); } };
  return { close: () => { on = false; ws.close(); }, send: o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); } };
}
