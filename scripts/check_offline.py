"""Exercise the built service worker using a disposable browser context."""
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:8018'


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={'width': 375, 'height': 812})
        page = context.new_page()
        page.goto(BASE + '/prepare', wait_until='domcontentloaded')
        # A registration can have an active worker while the page is still uncontrolled.
        # Require both activation and actual interception before disconnecting.
        page.wait_for_function("navigator.serviceWorker.controller?.state === 'activated'")
        help_page = page.goto(BASE + '/help')
        assert help_page and help_page.ok and help_page.from_service_worker
        assert page.evaluate("navigator.serviceWorker.controller?.state") == 'activated'
        page.close()
        context.set_offline(True)
        page = context.new_page()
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
        # The shell should run offline but must never bypass network authentication.
        retry = page.get_by_role('button', name='Retry', exact=True)
        retry.wait_for()
        assert page.get_by_role('alert').is_visible()
        assert not page.get_by_label('Workspace access key').count()
        context.set_offline(False)
        with page.expect_response(BASE + '/api/auth/status') as status:
            retry.click()
        assert status.value.ok and not status.value.from_service_worker
        retry.wait_for(state='hidden')
        assert page.evaluate('''async () => {
          const cachesByName = await Promise.all((await caches.keys()).map(key => caches.open(key)));
          const requests = (await Promise.all(cachesByName.map(cache => cache.keys()))).flat();
          return requests.every(request => !/^[/](api|auth|webhooks)([/]|$)/.test(new URL(request.url).pathname));
        }''')
        browser.close()


if __name__ == '__main__':
    main()
