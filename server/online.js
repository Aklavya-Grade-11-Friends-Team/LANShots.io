// Online play: friends at home reach this PC through a "tunnel". The free program cloudflared (from Cloudflare) opens a connection to the
// internet and gives us a web address; whoever opens that address lands on this server. The LAN works exactly as before, also without internet.
// Used by start-online.bat ("server.js --online"). Only this PC needs the program, friends just need a browser.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `
ONLINE PLAY IS NOT READY YET - the LAN works.
  1. Download "cloudflared-windows-amd64.exe" from Cloudflare:
     https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/
  2. Rename it to cloudflared.exe and put it into the same folder as start-online.bat.
  3. Start start-online.bat again.
`;

// Cloudflare prints the address 5-10 s before it exists on the internet. Whoever opens it too early gets "site not found", and the PC or router
// REMEMBERS that answer for many minutes. So the link is only shown when it really works. The check must not use the normal name lookup of this
// PC (that would cause exactly this problem): it asks Cloudflare over https and then opens the page directly at the IP address it was given.
const get = (url, opt = {}) => new Promise((ok, no) => {
  const r = https.get(url, { timeout: 4000, agent: false, ...opt }, res => { let s = ''; res.setEncoding('utf8'); res.on('data', d => s += d); res.on('end', () => ok({ code: res.statusCode, text: s })); res.on('error', no); });
  r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', no);
});
async function works(host) {
  const dns = JSON.parse((await get(`https://cloudflare-dns.com/dns-query?name=${host}&type=A`, { headers: { accept: 'application/dns-json' } })).text);
  const ip = (dns.Answer || []).find(a => a.type === 1)?.data; if (!ip) return false;
  return (await get(`https://${host}/`, { lookup: (h, o, cb) => o.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4) })).code === 200;
}
const WAIT_MS = 60000, wait = ms => new Promise(r => setTimeout(r, ms));
async function untilWorks(link, closed) { // true = checked twice in a row and fine, false = gave up
  if (process.env.TUNNEL_NOCHECK) return true; // for tests with a stand-in program
  const end = Date.now() + WAIT_MS; let good = 0;
  while (Date.now() < end && !closed()) { try { good = await works(new URL(link).hostname) ? good + 1 : 0; } catch { good = 0; } if (good >= 2) return true; await wait(1500); }
  return false;
}

export function startTunnel(port, onLink) { // onLink(url) is called when the address is ready, onLink('') when the connection is lost
  const own = path.join(HOME, 'cloudflared.exe'), exe = process.env.TUNNEL_EXE || (fs.existsSync(own) ? own : 'cloudflared');
  const args = [...(process.env.TUNNEL_ARGS ? [process.env.TUNNEL_ARGS] : []), 'tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`];
  let link = '', missing = false, closed = false, text = '';
  const child = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  console.log('\nOnline link: getting it ready, this takes about 15 seconds ...');
  const read = data => {
    text = (text + data).slice(-6000); const m = !link && text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
    if (m) {
      link = m[0];
      untilWorks(link, () => closed).then(good => {
        if (closed) return;
        console.log(`\nONLINE: send this link to your friends (it changes every time):\n  ${link}\n` + (good ? '' : '  (Could not check from this PC that it works. If it does not open, wait a minute, then restart start-online.bat.)\n')); onLink(link);
      });
    }
  };
  child.stdout.on('data', read); child.stderr.on('data', read);
  child.on('error', e => { missing = true; console.log(e.code === 'ENOENT' ? HELP : `Online play could not start: ${e.message}`); });
  child.on('exit', () => { closed = true; if (missing) return; console.log(link ? 'The online connection was closed. Restart start-online.bat for a new link. The LAN still works.' : 'Online play could not start. Is this PC connected to the internet, or does the network block it? Last messages:\n' + text.split('\n').slice(-6).join('\n')); link = ''; onLink(''); });
  const stop = () => { try { child.kill(); } catch {} };
  process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));
}
