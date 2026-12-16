"""Run against the static site with all AI responses mocked."""

import json
from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import load_fixture, start_blank, reopen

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
    load_fixture(t)
    t.fill("[data-path=full]", "Jordan Reed")
    t.click("[data-tab=job]")
    t.fill(
        "#posting", "React, Figma and TypeScript. Strong user research skills required."
    )
    assert not t.locator("#match").count()
    job_response = json.dumps({
        "overview": "Product designer <img src=x>",
        "required": ["React"], "preferred": [], "evidence": ["Figma"],
        "gaps": ["TypeScript not shown"], "terminology": ["Research"],
        "recommendations": [
            {"text": "Describe research", "section": "experience", "index": 1},
            {"text": "Clarify tools", "section": "skills"}
        ]
    })
    t.click("[data-tab=ats]")
    t.click("[data-go=experience]")
    t.click("[data-add=experience]")
    t.fill('[data-path="experience.3.role"]', "Team lead")
    assert "Team lead" in t.inner_text("#pages")
    t.on("dialog", lambda d: d.accept())
    t.click('[data-remove="experience.3"]')
    t.select_option("#template", "Modern")
    reopen(t)
    assert (
        t.inner_text("h1") == "Jordan Reed" and t.input_value("#template") == "Modern"
    )
    t.click("#plus")
    t.click("#expand")
    t.click("#expand")
    requests = []

    def mock(route):
        req = route.request
        if req.method == "GET":
            assert req.url.endswith("/v1/models") and req.post_data is None
            if req.headers.get("authorization") == "Bearer invalid":
                return route.fulfill(status=401, json={})
            return route.fulfill(json={"data": [{"id": model} for model in [
                "chat-mini", "chat-mini-plus", "text-embedding-3-small", "other"
            ]]})
        requests.append((req.url, req.headers, req.post_data))
        route.fulfill(
            json={
                "choices": [{"message": {"content": job_response if "resume" in json.loads(req.post_data_json["messages"][-1]["content"]) else "Clearer version"}}],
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
        t.click("#preferences")
        t.click("#settings")
        t.select_option("#provider", provider)
        assert t.input_value("#secret") == ""
        if provider != "Local":
            assert t.is_disabled("#loadModels")
            if provider == "OpenAI":
                t.fill("#secret", "invalid")
                t.click("#loadModels")
                t.wait_for_selector("#modelStatus:text('401')")
            t.fill("#secret", "test-secret-" + provider)
        else:
            t.fill("#url", "https://example.com")
            t.click("#loadModels")
            t.wait_for_selector("#modelStatus:text('localhost')")
            assert t.is_disabled("#connect")
            t.fill("#url", "http://localhost:11434/v1/chat/completions")
        t.click("#loadModels")
        t.wait_for_selector("#model")
        assert t.locator("[role=option]").count() == 3
        t.fill("#model", "made-up")
        t.press("#model", "Enter")
        assert t.is_disabled("#connect") and "No matching" in t.inner_text("#modelStatus")
        t.fill("#model", "MiNi")
        assert t.locator("[role=option]").count() == 2
        t.press("#model", "ArrowDown")
        assert t.get_attribute("#model", "aria-activedescendant") == "model-option-1"
        t.press("#model", "Enter")
        assert t.input_value("#model") == "chat-mini-plus"
        t.click("#model")
        t.press("#model", "Escape")
        assert t.is_visible("#model") and t.is_hidden("#modelList")
        if provider == "Local":
            t.fill("#url", "http://localhost:11434")
        else:
            t.fill("#secret", "test-secret-" + provider + "-updated")
        assert t.is_hidden("#model") and t.is_disabled("#connect")
        t.click("#loadModels")
        t.fill("#model", "mini")
        t.press("#model", "Enter")
        assert t.input_value("#model") == "chat-mini"
        t.click("#connect")
        t.click("[data-tab=edit]")
        t.click("[data-rewrite=summary]")
        t.click("#send")
        t.wait_for_selector("#apply")
        assert t.input_value("#body textarea") == (
            "Claude review" if provider == "Claude" else "Clearer version"
        )
        if provider == "OpenAI":
            t.click("#again")
            t.wait_for_selector("#apply")
            assert len(requests) == 2
        t.click("#apply" if provider == "OpenAI" else "#reject")
        assert t.input_value("#summary") == "Clearer version"
        assert "test-secret" not in t.evaluate("JSON.stringify(localStorage)")
        assert "Jordan Reed" not in requests[-1][-1]
        assert json.loads(requests[-1][-1])["model"] == "chat-mini"
        print(provider, "passed")
    assert "authorization" not in requests[-1][1]
    t.click("[data-tab=job]")
    t.click("#aiMatch")
    t.click("#send")
    t.wait_for_selector("#job #progress")
    assert not t.is_visible("#modal") and t.is_visible("#pages")
    assert "Product designer <img" in t.inner_text("#results")
    assert not t.locator("#results img").count()
    assert "Describe research" not in t.inner_text("#pages")
    assert "Jordan Reed" not in requests[-1][-1] and "TypeScript" in requests[-1][-1]
    t.click('[data-action=tailor]')
    assert t.input_value("#goal") == "tailor"
    t.click("#send")
    t.wait_for_selector("#apply")
    assert "Describe research" in requests[-1][-1]
    t.click("#reject")
    t.click('[data-action=add]')
    assert t.input_value("#goal") == "add" and t.is_visible("#notes")
    t.click("#close")
    t.click('[data-index="0"] [data-action=resolved]')
    t.click('[data-index="1"] [data-action=dismissed]')
    assert "0 of 2" in t.inner_text("#progress")
    job_response = '{"overview":'
    t.click("#aiMatch")
    t.click("#send")
    t.wait_for_selector("#message:text('Incomplete')")
    assert "Describe research" not in requests[-1][-1]
    t.click("#close")
    t.click('[data-index="1"] [data-action=open]')
    t.click('[data-index="1"] [data-action=edit]')
    assert t.evaluate("document.activeElement.id") == "skills"
    t.click("#section-experience summary")
    field = '[data-path="experience.1.description"]'
    original = t.input_value(field)
    t.click('[data-rewrite="experience.1.description"]')
    t.select_option("#goal", "add")
    assert "TypeScript" in t.input_value("#target")
    count = len(requests)
    t.click("#send")
    assert len(requests) == count and "Describe" in t.inner_text("#message")
    notes = "I took turns being on call"
    t.fill("#notes", notes)
    t.fill("#target", "Join the on-call rotation")
    t.click("#send")
    t.wait_for_selector("#apply")
    payload = json.loads(requests[-1][-1])["messages"][-1]["content"]
    assert json.loads(payload) == {
        "responsibility": notes, "posting": "Join the on-call rotation"
    }
    assert t.input_value(field) == original
    t.click("#reject")
    assert t.input_value("#notes") == notes
    t.click("#send")
    t.click("#again")
    t.wait_for_selector("#apply")
    assert json.loads(requests[-1][-1])["messages"][-1]["content"] == payload
    bullet = "Participated in an on-call rotation."
    t.fill("#body textarea", bullet)
    t.click("#apply")
    assert t.input_value(field) == original.rstrip() + "\n" + bullet
    assert bullet in t.inner_text("#pages") and "TypeScript" in t.input_value("#posting")
    assert notes not in t.evaluate("JSON.stringify(localStorage)")
    t.click("[data-add=experience]")
    t.click('[data-rewrite="experience.3.description"]')
    assert t.input_value("#goal") == "add"
    t.fill("#notes", notes)
    t.fill("#target", "")
    t.click("#send")
    t.click("#apply")
    assert t.input_value('[data-path="experience.3.description"]') == "Clearer version"
    t.click('[data-remove="experience.3"]')
    t.fill(
        '[data-path="experience.0.description"]',
        "\n".join("Completed milestone " + str(i) for i in range(70)),
        timeout=45000,  # This edit synchronously repaginates a multi-page résumé.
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
    reopen(t)
    t.click("[data-tab=job]")
    assert "1 of 2" in t.inner_text("#progress") and "Resolved" in t.inner_text("#results")
    assert "Résumé changed" in t.inner_text("#stale")
    assert t.eval_on_selector("#results","e => e.scrollWidth <= e.clientWidth")
    t.fill("#posting","Different role")
    assert "Previous posting" in t.inner_text("#stale")
    t.click('[data-index="0"] [data-action=open]')
    assert t.is_disabled("[data-action=tailor]")
    t.click("[data-action=clear]")
    assert not t.inner_text("#results")
    t.click("[data-tab=edit]")
    t.fill("[data-path=full]", "")
    assert t.input_value("[data-path=full]") == ""
    reopen(t)
    assert t.input_value("[data-path=full]") == ""
    assert not errors, errors
    count = len(requests)
    for filename in ["sample.pdf", "scan.pdf", "sample.docx"]:
        t.click("#import")
        t.set_input_files("#file", "test/fixtures/" + filename)
        t.wait_for_selector("#draft", timeout=60000)
        assert t.input_value("#draft [data-path=full]") == "Jordan Reed"
        assert t.input_value("#draft-skills") == "Python, SQL"
        assert "86/100" in t.inner_text("#estimate")
        assert t.eval_on_selector("dialog", "e => e.scrollWidth <= e.clientWidth")
        assert len(requests) == count
        if filename != "sample.docx":
            t.click("#cancelImport")
            assert t.input_value("#edit [data-path=full]") == ""
    for width in [1440, 320]:
        t.set_viewport_size({"width": width, "height": 800})
        for group in ["experience", "education"]:
            add = t.locator(f"#draft [data-more={group}]")
            field = t.locator(f'#draft [data-path^="{group}.0."]').last
            box = field.bounding_box()
            assert add.bounding_box()["y"] - box["y"] - box["height"] >= 12
        assert t.eval_on_selector("dialog", "e => e.scrollWidth <= e.clientWidth")
    t.click("[data-more=experience]")
    t.click('[data-delete="experience.1"]')
    assert t.locator("[data-delete^=experience]").count() == 1
    t.fill("#draft [data-path=title]", "Developer")
    t.click("#confirmImport")
    assert t.input_value("#edit [data-path=title]") == "Developer"
    t.click("#section-experience summary")
    t.fill('[data-path="experience.0.description"]', "Built 3 internal tools")
    assert "+14 pts" in t.inner_text("#scores")
    t.click("#recommend")
    assert "Improved" in t.inner_text("#ats")
    t.click("[data-tab=job]")
    t.fill("#posting", "Python Rust")
    t.click("[data-tab=edit]")
    t.click("#section-skills summary")
    t.fill("#skills", "Python, SQL, Rust")
    reopen(t)
    assert "Original 86/100" in t.inner_text("#scores")
    assert "+14 pts" in t.inner_text("#scores")
    t.click("[data-tab=job]")
    assert not t.inner_text("#results")
    t.click("[data-tab=edit]")
    t.click("#import")
    t.set_input_files("#file", {"name":"bad.docx","mimeType":"application/octet-stream","buffer":b"bad"})
    t.wait_for_selector("#status:text('Cannot read')")
    t.fill("#paste","Jordan Reed\nSkills: Python")
    t.click("#parse")
    t.click("#assist")
    t.fill("#secret","test-secret")
    t.click("#loadModels")
    t.click("#model-option-0")
    t.click("#connect")
    assert len(requests) == count
    t.click("#sendImport")
    t.wait_for_selector("#message:text('Invalid model response')")
    t.click("#back")
    assert t.input_value("#draft-skills") == "Python"
    t.click("#cancelImport")
    assert "+14 pts" in t.inner_text("#scores")
    t.fill("[data-path=full]", "")
    assert "Original" in t.inner_text("#scores")
    assert not errors, errors
    # A second port exercises real browser preflights without a model or API key.
    origin = f"http://127.0.0.1:{server.server_port}"
    calls = []

    class LocalModel(BaseHTTPRequestHandler):
        allowed = False

        def reply(self, data):
            self.send_response(200)
            if self.allowed:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(data).encode())

        def do_OPTIONS(self):
            calls.append(("OPTIONS", self.path))
            self.reply({})

        def do_GET(self):
            calls.append(("GET", self.path))
            self.reply({"data": [{"id": "example:latest"}]})

        def do_POST(self):
            payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            calls.append(("POST", self.path, payload["model"]))
            self.reply({"choices": [{"message": {"content": "Local rewrite"}}]})

    with ThreadingHTTPServer(("127.0.0.1", 0), LocalModel) as local:
        Thread(target=local.serve_forever, daemon=True).start()
        t = b.new_page(viewport={"width": 360, "height": 740}, has_touch=True)
        t.on("pageerror", lambda e: errors.append(str(e)))
        t.goto(origin)
        start_blank(t)
        t.fill("#summary", "A short summary.")
        t.click("#preferences")
        t.click("#settings")
        t.select_option("#provider", "Local")
        t.fill("#url", f"http://127.0.0.1:{local.server_port}")
        t.click("#loadModels")
        t.wait_for_selector("#modelStatus:text('Cannot reach')")
        assert origin in t.inner_text("#modelStatus")
        assert calls == [("OPTIONS", "/v1/models")]
        LocalModel.allowed = True
        t.click("#loadModels")
        t.wait_for_selector("#modelList")
        assert calls[-1] == ("GET", "/v1/models")
        assert all(call[0] != "POST" for call in calls)
        t.tap("#model-option-0")
        t.click("#connect")
        t.click("[data-rewrite=summary]")
        t.click("#send")
        t.wait_for_selector("#apply")
        assert t.input_value("#body textarea") == "Local rewrite"
        assert calls[-1] == ("POST", "/v1/chat/completions", "example:latest")
        local.shutdown()
    assert not errors, errors
    print("All checks passed")
