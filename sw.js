/* Einstein: serve o app a partir dos arquivos guardados no aparelho.
   - A página (index.html) e a lista de arquivos: tenta a internet primeiro (para receber
     atualizações) e, sem conexão, usa a cópia guardada.
   - Todo o resto (questões, imagens): usa a cópia guardada; se não houver, busca e guarda. */
const RUNTIME = 'ein-runtime';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const fresco = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/arquivos.json');
  e.respondWith(fresco ? redePrimeiro(req) : cachePrimeiro(req));
});

async function cachePrimeiro(req) {
  const guardado = await caches.match(req, { ignoreSearch: true });
  if (guardado) return guardado;
  try {
    const res = await fetch(req);
    if (!res.ok) return res;
    // guarda só depois de receber o arquivo inteiro
    const corpo = await res.blob();
    const copia = new Response(corpo, { headers: { 'Content-Type': res.headers.get('Content-Type') || '' } });
    (await caches.open(RUNTIME)).put(req, copia.clone());
    return copia;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'Sem conexão' });
  }
}

async function redePrimeiro(req) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    // um pedido de navegação não pode ser recriado com opções: busca pela URL
    const res = await fetch(req.url, { signal: ctrl.signal, cache: 'no-store', credentials: 'same-origin' });
    clearTimeout(t);
    if (res.ok) (await caches.open(RUNTIME)).put(req, res.clone());
    return res;
  } catch (err) {
    const guardado = await caches.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' ? (await caches.match('./', { ignoreSearch: true })) || (await caches.match('index.html', { ignoreSearch: true })) : null);
    return guardado || new Response('Sem conexão e sem cópia guardada.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
