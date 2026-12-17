// Local front for the hidden browser: it opens http://proxy -> here -> the demo workspace's signed
// Daytona preview links (app on 8080, live updates on 7361). The links live in <videoDir>/url-8080.txt and
// url-7361.txt (made by `sandbox.sh links <videoDir>`; they expire and are deleted after recording).
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path');
const agent = new https.Agent({ keepAlive: true, maxSockets: 24 });
const serve = (dir, port, target) => {
  const u = new URL(fs.readFileSync(path.join(dir, `url-${target}.txt`), 'utf8').trim());
  const opt = (req) => ({ host: u.host, port: 443, method: req.method, path: req.url, agent, headers: { ...req.headers, host: u.host, 'accept-encoding': 'identity', 'x-daytona-skip-preview-warning': 'true' } });
  const fix = (h) => { const o = { ...h }; if (o.location) o.location = o.location.replace(`https://${u.host}`, 'http://proxy').replace(`http://${u.host}`, 'http://proxy'); if (o['set-cookie']) o['set-cookie'] = o['set-cookie'].map((c) => c.replace(/;\s*secure/ig, '').replace(/;\s*domain=[^;]*/ig, '').replace(/samesite=none/ig, 'samesite=lax')); return o; };
  const s = http.createServer((q, r) => {
    const p = https.request(opt(q), (x) => {
      const h = fix(x.headers); delete h['content-security-policy-report-only']; delete h['strict-transport-security']; delete h.link;
      if (/html|json/.test(h['content-type'] || '')) { const b = []; x.on('data', (c) => b.push(c)); x.on('end', () => { const t = Buffer.from(Buffer.concat(b).toString().split(`https://${u.host}`).join('http://proxy').split(`https:\\/\\/${u.host}`).join('http:\\/\\/proxy')); delete h['transfer-encoding']; h['content-length'] = t.length; r.writeHead(x.statusCode, h); r.end(t); }); }
      else { r.writeHead(x.statusCode, h); x.pipe(r); }
    });
    p.on('error', () => { try { r.writeHead(502); r.end(); } catch {} }); q.pipe(p);
  });
  s.on('upgrade', (q, sock, head) => { const o = opt(q); o.agent = false; const p = https.request(o); p.on('upgrade', (x, us, uh) => { sock.write('HTTP/1.1 101 Switching Protocols\r\n' + Object.entries(x.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'); if (uh.length) sock.write(uh); us.pipe(sock).pipe(us); us.on('error', () => sock.destroy()); sock.on('error', () => us.destroy()); }); p.on('error', () => sock.destroy()); p.end(); });
  return new Promise((r) => s.listen(port, '127.0.0.1', r));
};
module.exports = (dir) => Promise.all([serve(dir, 18080, 8080), serve(dir, 7361, 7361)]);
