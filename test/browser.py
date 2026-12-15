"""Run against the static site with all AI responses mocked."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="public")
)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=which("google-chrome") or which("chromium"),
        args=["--no-sandbox"],
    )
    t = b.new_page(viewport={"width": 1440, "height": 930})
    t.set_default_timeout(10000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto(f"http://127.0.0.1:{server.server_port}")
    t.fill("[data-path=full]", "Jordan Reed")
    t.click("[data-tab=job]")
    t.fill(
        "#posting", "React, Figma and TypeScript. Strong user research skills required."
    )
    t.click("#match")
    assert "typescript" in t.inner_text(".tags") and "figma" in t.inner_text(".good")
    t.click("[data-tab=ats]")
    t.click("[data-go=experience]")
    t.click("[data-add=experience]")
    t.fill('[data-path="experience.3.role"]', "Team lead")
    assert "Team lead" in t.inner_text("#pages")
    t.on("dialog", lambda d: d.accept())
    t.click('[data-remove="experience.3"]')
    t.select_option("#template", "Modern")
    t.reload()
    assert (
        t.inner_text("h1") == "Jordan Reed" and t.input_value("#template") == "Modern"
    )
    t.click("#plus")
    t.click("#expand")
    t.click("#expand")
    requests = []

    def mock(route):
        req = route.request
        requests.append((req.url, req.headers, req.post_data))
        route.fulfill(
            json={
                "choices": [{"message": {"content": "Clearer version"}}],
                "content": [{"type": "text", "text": "Claude review"}],
            }
        )

    for url in [
        "https://api.openai.com/**",
        "https://api.anthropic.com/**",
        "http://localhost:11434/**",
    ]:
        t.route(url, mock)
    for provider in ["OpenAI", "Claude", "Local"]:
        t.click("#settings")
        t.select_option("#provider", provider)
        assert t.input_value("#secret") == ""
        if provider != "Local":
            t.fill("#secret", "test-secret-" + provider)
        else:
            t.fill("#url", "https://example.com")
            t.click("#connect")
            assert t.is_visible("#secret")
            t.fill("#url", "http://localhost:11434/v1/chat/completions")
        t.click("#connect")
        t.click("[data-tab=edit]")
        t.click("[data-rewrite=summary]")
        t.click("#send")
        t.wait_for_selector("#apply")
        assert t.input_value("#body textarea") == (
            "Claude review" if provider == "Claude" else "Clearer version"
        )
        t.click("#apply" if provider == "OpenAI" else "#reject")
        assert t.input_value("#summary") == "Clearer version"
        assert "test-secret" not in t.evaluate("JSON.stringify(localStorage)")
        assert "Jordan Reed" not in requests[-1][-1]
        print(provider, "passed")
    assert "authorization" not in requests[-1][1]
    t.click("[data-tab=job]")
    t.click("#aiMatch")
    t.click("#send")
    t.wait_for_selector("#tailor")
    assert "Jordan Reed" not in requests[-1][-1] and "TypeScript" in requests[-1][-1]
    t.click("#tailor")
    t.click("#close")
    t.click("[data-tab=edit]")
    t.click("#section-experience summary")
    t.fill(
        '[data-path="experience.0.description"]',
        "\n".join("Completed milestone " + str(i) for i in range(70)),
    )
    assert t.locator("article").count() >= 2
    print("pages", t.locator("article").count())
    for w in [1280, 1024, 910, 768, 390, 320]:
        t.set_viewport_size({"width": w, "height": 800})
        t.wait_for_timeout(100)
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth"), w
        if w <= 900:
            t.click("#mobile")
            assert t.is_visible("#pages")
            t.click("#mobile")
    t.click("#new")
    assert t.input_value("[data-path=full]") == ""
    t.reload()
    assert t.input_value("[data-path=full]") == ""
    assert not errors, errors
    print("All checks passed")
