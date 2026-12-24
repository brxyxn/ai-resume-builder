"""Check local onboarding, demo isolation, recommended layouts and unlock."""
import json
from xml.etree import ElementTree
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import PASSPHRASE, unlock

server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="public")
)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=which("google-chrome") or which("chromium"),
        args=["--no-sandbox"],
    )
    t = b.new_page(viewport={"width": 320, "height": 740})
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    origin = f"http://127.0.0.1:{server.server_port}"
    canonical = "https://resume-builder.xyx.dev/"
    crawler = b.new_page(java_script_enabled=False)
    crawler.goto(origin)
    title = crawler.title()
    assert "AI Resume Builder" in title
    assert crawler.get_attribute('link[rel="canonical"]', "href") == canonical
    assert crawler.get_attribute('meta[property="og:url"]', "content") == canonical
    assert crawler.get_attribute('meta[name="description"]', "content")
    assert crawler.get_attribute('meta[name="twitter:card"]', "content") == "summary_large_image"
    image = crawler.get_attribute('meta[property="og:image"]', "content")
    assert image.startswith(canonical)
    assert image == crawler.get_attribute('meta[name="twitter:image"]', "content")
    assert crawler.evaluate("""async url => {
        const img = new Image();
        img.src = url;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
    }""", image.replace(canonical, origin + "/")) == [1200, 630]
    assert canonical + "sitemap.xml" in crawler.request.get(origin + "/robots.txt").text()
    sitemap = ElementTree.fromstring(crawler.request.get(origin + "/sitemap.xml").body())
    assert [loc.text for loc in sitemap.findall(".//{*}loc")] == [canonical]
    intro = crawler.inner_text("#setup p")
    assert "ATS readiness" in intro
    crawler.close()

    t.goto(origin)
    t.wait_for_selector("#demo")
    assert t.inner_text("#setup p") == intro
    source = t.get_by_role("link", name="View source on GitHub", exact=False)
    assert source.is_visible()
    assert source.get_attribute("href") == "https://github.com/brxyxn/ai-resume-builder"
    assert source.get_attribute("target") == "_blank"
    assert "noopener" in source.get_attribute("rel").split()
    assert source.locator("img").evaluate("img => img.naturalWidth > 0")
    t.click("#demo")
    for width in (320, 630, 768, 1024, 320):
        t.set_viewport_size({"width": width, "height": 740})
        assert source.is_visible()
        assert t.evaluate("""() => [...document.querySelectorAll('header > *')].every(
            el => el.getBoundingClientRect().right <= innerWidth
        )""")
    assert t.title() == title
    assert t.input_value("[data-path=full]") == "Alex Morgan"
    t.fill("[data-path=full]", "Temporary")
    t.click("#preferences")
    assert t.is_disabled("#storage")
    t.keyboard.press("Escape")
    t.click("#createProfile")
    t.click("#scratch")
    assert t.input_value("[data-path=full]") == ""
    assert t.locator("#edit .entry").count() == 0
    t.reload()
    t.click("#setup details summary")
    t.fill("#paste", "Pat Jones\npat@example.org\nSkills\nPython")
    t.click("#parse")
    t.click("#buildLocal")
    assert t.input_value("[data-path=full]") == "Pat Jones"
    t.reload()
    t.set_input_files("#file", "test/fixtures/sample.pdf")
    t.click("#buildLocal")
    t.wait_for_selector("#career")
    assert t.input_value("[data-path=full]") == "Jordan Reed"
    t.fill("[data-path=full]", "Casey Reed")
    t.select_option("#career", "Postdoctoral researcher")
    t.click("#recommended")
    assert t.locator(".layoutCard strong").count() == 2
    t.click("[data-layout=post1]")
    assert "Casey Reed" in t.inner_text("#detail .paper")
    t.click("#useLayout")
    assert t.input_value("#career") == "Postdoctoral researcher"
    assert t.locator("#profileFields #section-publications textarea").count() == 1
    assert t.locator("#profileFields #section-research textarea").count() == 1
    t.click("#section-research summary")
    t.fill("#section-research textarea", "Studied sensor networks")
    t.click("#setupNext")
    t.click("#setupDesign")
    t.click("[data-layout=alumni]")
    t.click("#useLayout")
    t.click("#setupBack")
    assert t.locator("#profileFields #section-languages textarea").count() == 1
    assert t.locator("#profileFields #section-publications").count() == 0
    assert t.input_value("#section-research textarea") == "Studied sensor networks"
    assert t.input_value("[data-path=full]") == "Casey Reed"
    for step in ["Profile", "Preferences", "Done"]:
        assert t.inner_text('[aria-current="step"]') == step
        assert t.eval_on_selector("#setup", "e=> e.scrollWidth <= e.clientWidth")
        if step == "Done":
            break
        t.click("#setupNext")
    assert "Casey" in t.inner_text("#setup h1")
    assert "Session only" in t.inner_text("#setup dl")
    assert "Temporary" in t.inner_text("#setup dl")
    assert t.evaluate("localStorage.length + sessionStorage.length") == 0
    t.click("#setupBack")
    assert t.get_attribute("#setupSession", "aria-pressed") == "true"
    t.click("#setupPlain")
    assert not t.is_checked("#acceptRisk")
    t.click("#enable")
    assert t.is_visible("#modal")
    t.click("#close")
    assert t.get_attribute("#setupSession", "aria-pressed") == "true"
    assert t.evaluate("localStorage.length") == 0
    t.click("#setupAI")
    t.wait_for_selector("#provider")
    t.click("#close")
    t.click("#setupStorage")
    assert t.is_checked("#saveResume")
    t.select_option("#idleMinutes", "15")
    t.check("#saveJobs")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.click("#enable")
    t.wait_for_selector("#modal", state="hidden")
    t.wait_for_selector('#setupStorage[aria-pressed="true"]')
    assert "Passphrase" in t.inner_text("#setupStorage")
    t.click("#setupNext")
    for value in ["Save and protect", "Passphrase", "15 minutes", "Saved with résumés"]:
        assert value in t.inner_text("#setup dl")
    t.click("#setupNext")
    assert "Original" in t.inner_text("#scores")
    assert "Casey" not in t.evaluate("JSON.stringify(localStorage)")
    t.reload()
    unlock(t)
    assert not t.is_visible("#setup")
    assert t.input_value("[data-path=full]") == "Casey Reed"
    assert "Original" in t.inner_text("#scores")
    # Configure once, cancel, time out, retry and keep local extraction available.
    t = b.new_page(viewport={"width": 320, "height": 740})
    t.set_default_timeout(15000)
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.add_init_script("""const timeout = window.setTimeout;
        window.setTimeout = (fn, ms, ...args) =>
          timeout(fn, ms === 90000 && window.fastTimeout ? 500 : ms, ...args);""")
    calls = []
    pending = []
    source = "Pat Jones\nResearch\nStudied networks\nPublications\nNetwork Design, 2025"

    def mock(route):
        req = route.request
        if req.method == "GET":
            assert req.post_data is None and req.url.endswith("/models")
            return route.fulfill(json={"data": [{"id": "chat-mini"}, {"id": "chat-plus"}]})
        calls.append(json.loads(req.post_data_json["messages"][-1]["content"]))
        if len(calls) <= 2:
            pending.append(route)
            return
        answer = "invalid" if len(calls) < 5 else json.dumps({
            "full": "Pat Jones", "title": "Fabricated",
            "sections": {"research": "Studied networks", "publications": "Network Design, 2025"},
        })
        route.fulfill(json={"choices": [{"message": {"content": answer}}]})

    t.route("https://api.openai.com/**", mock)
    t.goto(f"http://127.0.0.1:{server.server_port}")
    t.set_input_files("#file", "test/fixtures/sample.docx")
    t.wait_for_selector("#buildAI")
    assert "sample.docx" in t.inner_text(".sourcePreview")
    assert t.eval_on_selector("#setup", "e=> e.scrollWidth <= e.clientWidth")
    t.click("#replaceSource")
    t.click("#setup details summary")
    t.fill("#paste", source)
    t.click("#parse")
    t.click("#buildAI")
    t.fill("#secret", "test-key")
    t.click("#loadModels")
    t.click("#model-option-0")
    t.click("#connect")
    assert source == t.inner_text("#modal pre")
    assert "OpenAI · chat-mini" in t.inner_text("#modal")
    assert t.inner_text("#back") == "Back to model selection"
    t.click("#back")
    assert t.input_value("#model") == "chat-mini"
    assert t.input_value("#secret") == "test-key"
    t.fill("#model", "plus")
    t.press("#model", "Enter")
    t.click("#connect")
    assert "OpenAI · chat-plus" in t.inner_text("#modal")
    assert source == t.inner_text("#modal pre")
    assert not calls
    with t.expect_request("**/chat/completions"):
        t.click("#sendImport")
    t.click("#back")
    t.click("#buildAI")
    t.evaluate("window.fastTimeout = true")
    t.click("#sendImport")
    t.wait_for_selector("#message:text('timed out')")
    t.evaluate("window.fastTimeout = false")
    for route in pending:
        route.abort()
    t.click("#sendImport")
    t.wait_for_selector("#message:text('Invalid model response')")
    t.click("#back")
    assert t.input_value("#model") == "chat-plus"
    t.click("#model-option-0")
    t.click("#connect")
    assert "OpenAI · chat-mini" in t.inner_text("#modal")
    t.click("#importOptions")
    t.click("#buildLocal")
    assert "Local extraction" in t.inner_text("#setup")
    t.once("dialog", lambda dialog: dialog.accept())
    t.click("#setupBack")
    t.click("#setup details summary")
    t.fill("#paste", source)
    t.click("#parse")
    t.click("#buildAI")
    t.click("#sendImport")
    t.wait_for_selector("#message:text('Invalid model response')")
    t.click("#sendImport")
    t.wait_for_selector("#career")
    assert calls == [{"text": source}] * 5
    assert "AI extraction" in t.inner_text("#setup")
    assert t.input_value("[data-path=full]") == "Pat Jones"
    assert not t.input_value("[data-path=title]")
    assert t.input_value("#section-publications textarea") == "Network Design, 2025"
    t.select_option("#career", "Postdoctoral researcher")
    t.click("#recommended")
    t.click("[data-layout=post1]")
    t.click("#useLayout")
    assert t.input_value("#section-research textarea") == "Studied networks"
    t.click("#setupNext")
    assert "OpenAI · chat-mini" in t.inner_text("#setupAI")
    t.click("#setupAI")
    assert t.input_value("#model") == "chat-mini"
    assert t.is_enabled("#connect")
    t.click("#close")
    assert calls == [{"text": source}] * 5
    assert t.evaluate("localStorage.length + sessionStorage.length") == 0
    t.click("#setupStorage")
    assert t.is_checked("#saveResume")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.click("#enable")
    t.wait_for_selector("#modal", state="hidden")
    t.click("#setupNext")
    t.click("#setupNext")
    saved = t.evaluate("JSON.stringify(localStorage)")
    assert "test-key" not in saved and "Studied networks" not in saved
    t.reload()
    unlock(t)
    assert t.input_value("#section-research textarea") == "Studied networks"
    assert "Original" in t.inner_text("#scores")
    # A failed second request can be retried without resending the first.
    t = b.new_page(viewport={"width": 375, "height": 800})
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.set_default_timeout(10000)
    intro = "Pat Jones\n" + "Some text\n" * 160
    rest = "Research\nStudied networks\n" + "More text\n" * 140
    requests = []

    def local(route):
        req = route.request
        if req.method == "GET":
            return route.fulfill(json={"data": [{"id": "qwen3:8b"}, {"id": "qwen3:14b"}]})
        fragment = json.loads(req.post_data_json["messages"][-1]["content"])["text"]
        requests.append(fragment)
        answer = {"full": "Pat Jones", "sections": {"research": "Studied networks"}}
        reason = "length" if len(requests) in (1, 3, 6) else "stop"
        route.fulfill(json={"choices": [{"finish_reason": reason,
            "message": {"content": json.dumps(answer)}}]})

    t.route("http://127.0.0.1:11434/**", local)
    t.goto(f"http://127.0.0.1:{server.server_port}")
    for attempt in range(2):
        t.click("#setup details summary")
        t.fill("#paste", intro + rest)
        t.click("#parse")
        t.click("#buildAI")
        if not attempt:
            t.select_option("#provider", "Local")
            t.click("#loadModels")
            t.click("#model-option-0")
            t.click("#connect")
            assert not requests
            t.click("#sendImport")
            t.wait_for_selector("#message:text('token limit')")
        t.click("#splitImport")
        t.wait_for_selector("#message:text('Part 2 of 2 failed')")
        if attempt:
            t.click("#partialImport")
            assert "Partial AI extraction" in t.inner_text("#setup")
            assert not t.locator("#section-research").count()
        else:
            t.click("#back")
            assert t.input_value("#provider") == "Local"
            t.click("#model-option-1")
            t.click("#connect")
            assert "Continue from part 2" in t.inner_text("#splitImport")
            assert t.inner_text("#modal pre") == rest.strip()
            assert len(requests) == 3
            t.click("#splitImport")
            t.wait_for_selector("#career")
            assert requests == [(intro + rest).strip(), intro.strip(), rest.strip(), rest.strip()]
            assert t.input_value("#section-research textarea") == "Studied networks"
            t.once("dialog", lambda dialog: dialog.accept())
            t.click("#setupBack")
    assert t.input_value("[data-path=full]") == "Pat Jones"
    # No provider or passphrase is needed for explicitly unencrypted storage.
    t = b.new_page(viewport={"width": 320, "height": 740})
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto(f"http://127.0.0.1:{server.server_port}")
    t.click("#scratch")
    t.fill("[data-path=full]", "Original Name")
    t.click("#setupNext")
    t.click("#setupPlain")
    t.check("#acceptRisk")
    t.click("#enable")
    t.wait_for_selector('#setupPlain[aria-pressed="true"]')
    assert "Unencrypted" in t.inner_text("#setupPlain")
    t.click("#setupBack")
    t.fill("[data-path=full]", "Updated Name")
    t.click("#setupNext")
    assert t.get_attribute("#setupPlain", "aria-pressed") == "true"
    t.click("#setupNext")
    assert "Save on this device" in t.inner_text("#setup dl")
    assert "Not connected" in t.inner_text("#setup dl")
    t.click("#setupNext")
    t.wait_for_selector('#saved:text-is("Saved locally")')
    t.reload()
    assert t.input_value("[data-path=full]") == "Updated Name"
    assert not t.is_visible("#setup")
    # When the browser blocks storage the session-only flow remains usable.
    t = b.new_page()
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.add_init_script("""Object.defineProperty(window, "localStorage", {
        get() { throw new DOMException("Storage blocked", "SecurityError") }
    })""")
    t.goto(f"http://127.0.0.1:{server.server_port}")
    t.click("#scratch")
    t.click("#setupNext")
    assert t.is_disabled("#setupPlain") and t.is_disabled("#setupStorage")
    assert "unavailable" in t.inner_text(".setupNotice")
    t.click("#setupNext")
    t.click("#setupNext")
    t.wait_for_selector("#preferences")
    assert not errors, errors
    print("Onboarding passed")
    b.close()
