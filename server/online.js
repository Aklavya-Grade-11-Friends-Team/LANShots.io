// Online play: friends at home reach this PC through a "tunnel". The free program cloudflared (from Cloudflare) opens a connection to the
// internet and gives us a web address; whoever opens that address lands on this server. The LAN works exactly as before, also without internet.
// Used by start-online.bat ("server.js --online"). Only this PC needs the program, friends just need a browser.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `
ONLINE PLAY IS NOT READY YET - the LAN works.
  1. Download "cloudflared-windows-amd64.exe" from Cloudflare:
     https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/
  2. Rename it to cloudflared.exe and put it into the lan-fps folder.
  3. Start start-online.bat again.
`;

export function startTunnel(port, onLink) { // onLink(url) is called when the address is ready, onLink('') when the connection is lost
  const own = path.join(HOME, 'cloudflared.exe'), exe = process.env.TUNNEL_EXE || (fs.existsSync(own) ? own : 'cloudflared');
  const args = [...(process.env.TUNNEL_ARGS ? [process.env.TUNNEL_ARGS] : []), 'tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`];
  let link = '', missing = false, text = '';
  const child = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const read = data => {
    text = (text + data).slice(-6000); const m = !link && text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
    if (m) { link = m[0]; console.log(`\nONLINE: send this link to your friends (it changes every time):\n  ${link}\n`); onLink(link); }
  };
  child.stdout.on('data', read); child.stderr.on('data', read);
  child.on('error', e => { missing = true; console.log(e.code === 'ENOENT' ? HELP : `Online play could not start: ${e.message}`); });
  child.on('exit', () => { if (missing) return; console.log(link ? 'The online connection was closed. Restart start-online.bat for a new link. The LAN still works.' : 'Online play could not start. Is this PC connected to the internet, or does the network block it? Last messages:\n' + text.split('\n').slice(-6).join('\n')); link = ''; onLink(''); });
  const stop = () => { try { child.kill(); } catch {} };
  process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));
}
