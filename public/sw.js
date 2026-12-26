// Network only. Never store responses, intercept API traffic or replay a write.
// Let the browser activate updates when existing clients close.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/" || url.search) return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Offline – CivicShield</title>
    <style>:root{color-scheme:light dark}main{max-width:28rem;margin:12vh auto;padding:1rem;font:1rem/1.6 system-ui}h1{font-size:1.5rem}</style>
    <main>CivicShield<h1>Unable to connect</h1>
    <p>The map and reporting service need a connection. Check your network, then try again.</p>
    <a href="/">Retry public map</a></main></html>`,
    { status: 503, headers: { "Content-Type": "text/html;charset=UTF-8", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } }
  )));
});
