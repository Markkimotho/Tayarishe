"""Exercise real service worker upgrades against a disposable origin and synthetic shell."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


def main():
    dist = Path(__file__).resolve().parents[1] / 'frontend/dist'
    worker = (dist / 'sw.js').read_text()
    revision = re.search(r"var REVISION = '([a-f0-9]{24})';", worker)
    assert revision, 'Build must stamp its offline worker'
    version = 'original'
    disconnected = False

    class Origin(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            # Some Chromium versions still allow worker-initiated loopback
            # requests through context.set_offline. Drop the origin too.
            if disconnected:
                self.close_connection = True
                return
            path = urlsplit(self.path).path
            tag = version
            status, mime = 200, 'text/html'
            if path == '/sw.js':
                body = worker.replace(revision[1], tag)
                mime = 'text/javascript'
            elif path == '/sw-strategy.js':
                body = (dist / 'sw-strategy.js').read_text()
                mime = 'text/javascript'
            elif path.startswith('/assets/'):
                if tag == 'missing':
                    status, body = 404, 'missing'
                elif tag == 'fallback':
                    body = '<!doctype html>unexpected login page'
                else:
                    mime = 'application/javascript'
                    body = f'document.body.textContent = "{tag}";'
            elif path == '/prepare':
                body = f'<body><script src="/assets/{tag}.js"></script></body>'
            else:
                body = 'synthetic'
            self.send_response(status)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Type', mime)
            self.end_headers()
            self.wfile.write(body.encode())

    with ThreadingHTTPServer(('127.0.0.1', 0), Origin) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}'
        browser = pw.chromium.launch()
        try:
            context = browser.new_context()
            page = context.new_page()
            page.goto(base + '/prepare')
            page.evaluate("navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)")
            page.wait_for_function("navigator.serviceWorker.controller?.state === 'activated'")
            for version in ('missing', 'fallback', 'replacement'):
                state = page.evaluate("""async () => {
                  const reg = await navigator.serviceWorker.ready;
                  return new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('Worker update stalled')), 15000);
                    reg.addEventListener('updatefound', () => {
                      const worker = reg.installing;
                      worker.addEventListener('statechange', () => {
                        if (['activated', 'redundant'].includes(worker.state)) {
                          clearTimeout(timer);
                          resolve(worker.state);
                        }
                      });
                    }, {once: true});
                    reg.update().catch(reject);
                  });
                }""")
                success = version == 'replacement'
                assert state == ('activated' if success else 'redundant'), (version, state)
                expected = version if success else 'original'
                assert page.evaluate("caches.keys().then(keys => keys.filter(k => k.startsWith('prep-shell-')))") == [
                    'prep-shell-' + expected]
                disconnected = True
                context.set_offline(True)
                fresh = context.new_page()
                response = fresh.goto(base + '/quiz')
                assert response and response.from_service_worker
                assert fresh.locator('body').inner_text() == expected, (version, fresh.content(), expected)
                assert fresh.evaluate("fetch('/api/profile').then(() => false, () => true)")
                fresh.close()
                disconnected = False
                context.set_offline(False)
                assert page.evaluate("fetch('/api/profile').then(r => r.ok)")
                assert page.evaluate("caches.match('/api/profile').then(r => !r)")
        finally:
            browser.close()
            server.shutdown()
    print('Offline upgrades passed for missing scripts, invalid MIME, recovery and replacement.')


if __name__ == '__main__':
    main()
