// WebSocket link to the host. Plain ws:// because the page is served over http on the LAN.
export function connect(name, onMsg) {
  const ws = new WebSocket(`ws://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name }));
  ws.onmessage = e => onMsg(JSON.parse(e.data));
  ws.onclose = () => onMsg({ t: 'closed' });
  return { send: o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); } };
}
