"""Exercise template selection, layout persistence and selectable PDF text."""


import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import load_fixture, reopen, wait_saved, PASSPHRASE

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
    t.set_default_timeout(30000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto(f"http://127.0.0.1:{server.server_port}")
    load_fixture(t)
    t.fill("[data-path=full]", "Jordan Reed")
    skills = "Programming: Python, Go\nSQL, Git\nTools: CI: CD\n<em>Cloud</em>: AWS"
    if not t.is_visible("#skills"):
        t.click("#section-skills summary")
    t.fill("#skills", skills)
    assert t.inner_text("#skills-help").startswith("Enter one category")
    t.click("#templates")
    assert t.locator(".layoutCard").count() == 15
    # A wrapped picker icon adds a second line to the career filter.
    assert t.eval_on_selector("#stage", "e => e.offsetHeight <= 46")
    t.select_option("#stage", "Postdoctoral researcher")
    assert t.locator(".layoutCard").count() == 2
    t.click("[data-layout=post1]")
    t.select_option("#theme", "Compact")
    t.select_option("#sourceChoice", label="My résumé")
    assert "Jordan Reed" in t.inner_text("#detail .paper")
    t.click("#backGallery")
    t.select_option("#stage", "All stages")
    t.click("[data-layout=post1]")
    t.click("#useLayout")
    assert t.is_visible('[data-path="sections.research.body"]')
    assert t.locator("#section-research textarea").bounding_box()["y"] < 900
    assert t.locator("#section-publications textarea").count() == 1
    assert "Publications" not in t.inner_text("#pages")
    t.click("#sections")
    assert not t.locator('#extra option[value="research"]').count()
    t.click("#close")
    t.fill('[data-path="sections.research.title"]',"Field work")
    t.fill('[data-path="sections.research.body"]',"Research assistant | 2024\n- Tested sensors")
    t.click("#sections")
    t.locator('[aria-label="Move Field work"]').press("Space")
    t.keyboard.press("ArrowUp")
    t.keyboard.press("Enter")
    t.click("#close")
    reopen(t)
    assert t.locator("#section-publications textarea").count() == 1
    assert t.inner_text("#pages h2") == "Field work"
    assert t.input_value("#template") == "Compact"
    assert "Tested sensors" in t.inner_text("#pages")
    t.set_viewport_size({"width":320,"height":750})
    t.click("#templates")
    t.click("[data-layout=alumni]")
    assert t.eval_on_selector("dialog","e=>e.scrollWidth<=e.clientWidth")
    t.click("#useLayout")
    assert t.locator("#section-publications").count() == 0
    assert t.is_visible("#section-languages textarea")
    t.click("#mobile")
    assert "Tested sensors" in t.inner_text("#pages")
    t.click("#mobile")
    t.click("#section-research summary")
    t.fill('[data-path="sections.research.body"]', "\n".join(
        f"- Investigated sample {i} with the research group" for i in range(85)
    )+"\nEndMarker")
    t.evaluate("document.fonts.ready")
    wait_saved(t)
    resume = t.evaluate("""async password=>{
        const {derive,decrypt,vaultKey}=await import('./vault.js');
        const raw=localStorage.getItem(vaultKey);
        const data = await decrypt(await derive(password,JSON.parse(raw).salt),raw);
        return data.documents[data.active].resume;
    }""", PASSPHRASE)
    assert resume["skills"] == skills
    t.evaluate("""async r => {
        const {drawPages} = await import('./preview.js');
        const card = document.createElement('div');
        drawPages(card, r, true);
        if (card.querySelector('em') || card.querySelector('p strong')?.textContent !== 'Programming:')
            throw Error('Invalid skills thumbnail');
    }""", resume)
    for width in (320,1440):
        t.set_viewport_size({"width":width,"height":900})
        if width == 320:
            t.click("#mobile")
        for layout in t.evaluate("async()=> (await import('./layouts.js')).layouts.slice(1).map(x=>x.id)"):
            for theme in ("Classic","Modern","Compact"):
                count = t.evaluate("""async ([layout, template, r])=>{
                    const {preview}=await import('./preview.js');
                    preview({...r,layout,template});
                    const pages=[...document.querySelectorAll("#pages article")];
                    return pages.length;
                }""",[layout,theme,resume])
                assert count >= 2, (layout,theme)
                assert t.locator("#pages p strong").all_text_contents() == [
                    "Programming:", "Tools:", "<em>Cloud</em>:"
                ]
                assert skills in t.inner_text("#pages").replace("\n\n", "\n")
                assert "EndMarker" in t.inner_text("#pages")
                assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
                if width == 1440:
                    pdf=t.pdf(prefer_css_page_size=True)
                    assert pdf.startswith(b"%PDF")
                    info=t.evaluate("""async bytes=>{
                        const lib=await import('./vendor/pdf.min.mjs');
                        lib.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.min.mjs';
                        const task=lib.getDocument({data:Uint8Array.from(atob(bytes), c=>c.charCodeAt(0))});const doc=await task.promise;
                        const text=[];
                        for(let i=1;i<=doc.numPages;i++){
                            const page=await doc.getPage(i);
                            text.push((await page.getTextContent()).items.map(x=>x.str).join(''));
                        }
                        await task.destroy();
                        return text;
                    }""",base64.b64encode(pdf).decode())
                    assert len(info)==count,(layout,theme,count,len(info))
                    assert "EndMarker" in "".join(info),(layout,theme)
                    assert "Programming:Python,Go" in "".join("".join(info).split())
                    assert all("jordan" in page.lower() for page in info),(layout,theme)
        if width == 320:
            t.click("#mobile")
    long_line = "Programming: " + "Python, Go, " * 1000 + "Tools: Git"
    t.evaluate("""async skills => {
        const {blank} = await import('./resume.js');
        const {preview} = await import('./preview.js');
        preview({...blank(), skills});
    }""", long_line)
    assert t.locator("#pages article").count() > 1
    assert t.locator("#pages p strong").all_text_contents() == ["Programming:"]
    assert long_line.split() == " ".join(t.locator("#pages p").all_text_contents()).split()
    assert not errors, errors
    print("All 42 layout and theme combinations passed desktop, mobile and PDF checks")
