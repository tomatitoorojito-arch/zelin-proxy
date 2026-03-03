import http from 'http';
import https from 'https';

const PORT          = process.env.PORT || 3000;
const PROXY_SECRET  = process.env.PROXY_SECRET || 'zelin-proxy-2025-tomatesmp';

const ALLOWED_HOSTS = [
  'api.groq.com',
  'openrouter.ai',
  'api.mistral.ai',
  'api.together.xyz',
  'api.deepseek.com',
  'api.cohere.ai',
  'api.fireworks.ai',
  'router.huggingface.co',
  'api.bytez.com',
];

const server = http.createServer(async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // Auth
  if (req.headers['x-proxy-secret'] !== PROXY_SECRET) {
    res.writeHead(401); res.end('Unauthorized'); return;
  }

  // Target URL
  const targetUrl = req.headers['x-target-url'];
  if (!targetUrl) { res.writeHead(400); res.end('Missing X-Target-Url'); return; }

  let parsed;
  try { parsed = new URL(targetUrl); } catch {
    res.writeHead(400); res.end('Invalid URL'); return;
  }

  if (!ALLOWED_HOSTS.includes(parsed.hostname)) {
    res.writeHead(403); res.end(`Host not allowed: ${parsed.hostname}`); return;
  }

  // Leer body
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);

  // Reenviar request
  const proxyHeaders = { ...req.headers };
  delete proxyHeaders['x-proxy-secret'];
  delete proxyHeaders['x-target-url'];
  delete proxyHeaders['host'];
  proxyHeaders['host'] = parsed.hostname;

  const options = {
    hostname: parsed.hostname,
    port    : parsed.port || 443,
    path    : parsed.pathname + parsed.search,
    method  : req.method,
    headers : proxyHeaders,
  };

  const lib = parsed.protocol === 'https:' ? https : http;

  const proxyReq = lib.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.error('[Proxy] Error:', err.message);
    if (!res.headersSent) { res.writeHead(502); res.end('Proxy error: ' + err.message); }
  });

  if (body.length) proxyReq.write(body);
  proxyReq.end();
});

server.listen(PORT, () => console.log(`[Zelin Proxy] Corriendo en puerto ${PORT}`));
