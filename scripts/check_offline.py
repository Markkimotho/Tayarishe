"""Exercise the built service worker using a disposable browser context."""
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:8018'


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={'width': 375, 'height': 812})
        page = context.new_page()
        page.goto(BASE + '/prepare', wait_until='domcontentloaded')
        page.wait_for_function("async () => !!(await navigator.serviceWorker.getRegistration())?.active")
        page.goto(BASE + '/help')
        context.set_offline(True)
        response = page.goto(BASE + '/quiz', wait_until='domcontentloaded')
        assert response and response.from_service_worker and response.ok
        assert page.locator('#root').count() == 1
        assert page.evaluate("""async () => {
          const urls = [...document.querySelectorAll('script[src],link[rel=stylesheet]')]
            .map(tag => tag.src || tag.href).filter(url => url.includes('/assets/'));
          const assets = await Promise.all(urls.map(url => caches.match(url)));
          return assets.length > 0 && assets.every(response => response?.ok) &&
            !(await caches.match('/api/profile'));
        }""")
        browser.close()


if __name__ == '__main__':
    main()
