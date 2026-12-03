"""Browser regression coverage for the orbit-to-interior camera path."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import threading

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
PRINEVILLE = "osm-relation-19988712"
LENOIR = "osm-relation-9474864"
NEW_CARLISLE = "amazon-anthropic-new-carlisle"


class AtlasHTTPServer(ThreadingHTTPServer):
    request_queue_size = 64


class QuietHTTP(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass


def wait_for_camera(page):
    page.wait_for_function('globe && !globe.dirty && !document.querySelector(".flight-moving")')


def launch(page, site):
    page.locator(".flight-dock [data-flight-routes]").click()
    page.locator(f'[data-flight-launch="{site}"]').click()
    expect(page.locator(".flight-dock-title")).not_to_have_text("Camera path")


def step(page, depth):
    item = page.locator(f'.flight-dock [data-flight-step="{depth}"]')
    item.click()
    expect(item).to_have_attribute("aria-current", "step")
    wait_for_camera(page)

def cutaway_view(page):
    return page.evaluate("({plan: globe.plan, yaw: globe.yaw, pitch: globe.pitch, zoom: globe.zoom, zone: globe.zone.id})")


with AtlasHTTPServer(("127.0.0.1", 0), partial(QuietHTTP, directory=str(ROOT))) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=shutil.which("chromium") or playwright.chromium.executable_path,
                args=["--no-sandbox"],
            )
            page = browser.new_page(viewport={"width": 1440, "height": 1000})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(base + "index.html")
            expect(page.locator(".flight-intro h1")).to_contain_text("From orbit")
            page.wait_for_function('globe?.canvas?.dataset.terrain === "natural-earth"')
            page.locator(".flight-entry [data-flight-step]").click()
            expect(page.locator(".flight-moving")).to_have_count(1)
            wait_for_camera(page)
            assert page.evaluate("!uaState.orbit && !globe.flat && globe.zoom > 1")
            launch(page, PRINEVILLE)
            expect(page.locator('.flight-dock [data-flight-step="1"]')).to_have_attribute("aria-current", "step", timeout=6000)
            page.locator("#ua-map").press("ArrowLeft")
            expect(page.locator("[data-flight-play]")).to_have_text("Play")
            for depth in range(2, 7):
                step(page, depth)
                if depth >= 3:
                    assert page.evaluate("uaState.selected") == PRINEVILLE
            page.locator("#ua-map").press("ArrowLeft")
            page.locator("#ua-map").press("=")
            wait_for_camera(page)
            exterior_camera = page.evaluate("globe.snapshot()")
            assert exterior_camera["zoom"] != 1
            step(page, 7)
            assert page.evaluate("uaState.sceneCamera") == exterior_camera
            expect(page.locator(".ua-map-head h2")).to_have_text("Prineville · Interior")
            page.locator('[data-flight-section="plan"]').click()
            expect(page.locator('[data-flight-zone="racks"]')).to_have_attribute("aria-pressed", "true")
            page.locator('[data-flight-zone="return"]').click()
            expect(page.locator(".flight-zone-text")).to_contain_text("exhaust")
            page.locator('[data-flight-zone="supply"]').click()
            assert page.evaluate("!globe.plan")
            original_yaw = page.evaluate("globe.yaw")
            page.locator("#ua-map").press("ArrowRight")
            page.locator("#ua-map").press("ArrowUp")
            page.locator("#ua-map").press("=")
            assert page.evaluate("globe.yaw") > original_yaw
            page.locator('[data-flight-section="plan"]').click()
            page.locator('[data-flight-zone="return"]').click()
            shared_view = cutaway_view(page)
            page.locator(".flight-interior-panel [data-ua-share]").click()
            share_url = page.locator("#ua-share-url").input_value()
            assert "interiorView=" in share_url
            page.keyboard.press("Escape")
            page.reload()
            expect(page.locator(".flight-interior-panel")).to_be_visible()
            expect(page.locator('[data-flight-section="plan"]')).to_have_attribute("aria-pressed", "true")
            expect(page.locator('[data-flight-zone="return"]')).to_have_attribute("aria-pressed", "true")
            assert page.url == share_url and cutaway_view(page) == shared_view

            next_view = page.evaluate("""() => {
                document.querySelector('[data-flight-zone="racks"]').click();
                document.querySelector('.flight-cutaway-tools [data-ua-map="out"]').click();
                const view = {...uaState.interiorView};
                document.querySelector('[data-flight-exterior]').click();
                return view;
            }""")
            wait_for_camera(page)
            assert page.evaluate("globe instanceof UnifiedFacilityScene && uaState.selected") == PRINEVILLE
            assert page.evaluate("globe.snapshot()") == exterior_camera
            assert "interiorView=" not in page.url
            page.go_back()
            expect(page.locator(".flight-interior-panel")).to_be_visible()
            assert page.url != share_url and cutaway_view(page) == next_view
            page.reload()
            expect(page.locator(".flight-interior-panel")).to_be_visible()
            assert cutaway_view(page) == next_view

            invalid_url = page.evaluate("""url => {
                const link = new URL(url);
                const params = new URLSearchParams(link.hash.split('?')[1]);
                const view = JSON.parse(params.get('interiorView'));
                params.set('interiorView', JSON.stringify({...view, zoom: 9000}));
                link.hash = '#atlas?' + params;
                return link.href;
            }""", share_url)
            page.goto(invalid_url)
            expect(page.locator('[data-flight-section="section"]')).to_have_attribute("aria-pressed", "true")
            expect(page.locator('[data-flight-zone="supply"]')).to_have_attribute("aria-pressed", "true")
            assert cutaway_view(page)["zoom"] == 1
            assert page.evaluate("uaState.sceneCamera") == exterior_camera
            page.goto(share_url)
            expect(page.locator('[data-flight-zone="return"]')).to_have_attribute("aria-pressed", "true")
            assert cutaway_view(page) == shared_view
            step(page, 6)
            assert page.evaluate("globe.snapshot()") == exterior_camera

            launch(page, LENOIR)
            step(page, 7)
            expect(page.locator(".flight-video")).to_have_count(0)
            page.route("https://www.youtube-nocookie.com/**", lambda route: route.fulfill(status=200, body="Player fixture"))
            page.locator("[data-flight-video]").click()
            expect(page.locator(".flight-video")).to_have_attribute("src", "https://www.youtube-nocookie.com/embed/avP5d16wEp0?autoplay=1")
            assert not errors, errors
            page.close()

            offline = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
            requests = []
            offline.on("request", lambda request: requests.append(request.url) if not request.url.startswith(base) else None)
            offline.goto(base + "compute_atlas.html")
            expect(offline.locator(".flight-intro h1")).to_be_visible()
            offline.context.set_offline(True)
            launch(offline, NEW_CARLISLE)
            expect(offline.locator("[data-flight-play]")).to_have_text("Play")
            step(offline, 6)
            offline.wait_for_function("globe?.imageReady")
            assert offline.evaluate("globe.manifest.id") == "new-carlisle-sr2-2025"
            expect(offline.locator('[data-flight-step="7"]')).to_have_count(0)
            launch(offline, PRINEVILLE)
            step(offline, 7)
            for width in (390, 320):
                offline.set_viewport_size({"width": width, "height": 844})
                assert offline.evaluate("document.documentElement.scrollWidth <= innerWidth")
                expect(offline.locator(".flight-interior-rail")).to_be_visible()
                expect(offline.locator(".flight-moving")).to_have_count(0)
            assert not requests, requests
            browser.close()
    finally:
        server.shutdown()

print("Passed orbit, camera transitions, three routes, interior controls, history, and offline phone checks.")
