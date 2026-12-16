import json
from datetime import UTC, date, datetime, timedelta
from hmac import compare_digest
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, Response
from jinja2 import Environment, FileSystemLoader, select_autoescape

from news.links import is_web_link
from news.store.stories import Store

ROOT = Path(__file__).parent
ZONE = ZoneInfo("America/Guatemala")
TOPICS = (
    "Models",
    "Tools & Products",
    "Research",
    "Hardware",
    "Policy & Safety",
    "Business",
)


def relative(stamp: str, now: datetime) -> str:
    minutes = int((now - datetime.fromisoformat(stamp)).total_seconds() / 60)
    if minutes < 1:
        return "Just now"
    if minutes < 60:
        return f"{minutes} min ago"
    if minutes < 1440:
        return f"{minutes // 60} hr ago"
    return f"{minutes // 1440}d ago"


def create_app(
    store: Store, origin_secret: str, now=lambda: datetime.now(UTC)
) -> FastAPI:
    if not origin_secret.strip():
        raise ValueError("Missing origin secret")
    app = FastAPI(
        openapi_url=None, docs_url=None, redoc_url=None, redirect_slashes=False
    )
    assets = json.loads((ROOT / "static/manifest.json").read_text())
    env = Environment(
        loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape()
    )
    env.globals.update(
        assets=assets,
        topics=TOPICS,
        web_link=is_web_link,
        relative=relative,
        local=lambda stamp: datetime.fromisoformat(stamp).astimezone(ZONE),
    )

    @app.middleware("http")
    async def protect(request: Request, call_next):
        secret = request.headers.getlist("x-origin-secret")
        if len(secret) != 1 or not compare_digest(
            secret[0].encode(), origin_secret.encode()
        ):
            return Response(status_code=403, headers={"Cache-Control": "no-store"})
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        if response.status_code != 200:
            response.headers["Cache-Control"] = "no-store"
        else:
            response.headers.setdefault(
                "Cache-Control", "public, max-age=60, s-maxage=300"
            )
        return response

    def render(name, status=200, **context):
        return HTMLResponse(
            env.get_template(name + ".html").render(**context), status_code=status
        )

    def listing(before: date | None, fragment: bool):
        instant = now()
        today = instant.astimezone(ZONE).date()
        days = store.list_days(before.isoformat() if before else None, 4)
        groups = [(date.fromisoformat(d), store.stories_for_day(d)) for d in days[:3]]
        return render(
            "days" if fragment else "home",
            groups=groups,
            now=instant,
            today=today,
            yesterday=today - timedelta(days=1),
            older=days[2] if len(days) > 3 else None,
            pending=[] if fragment else store.pending(30),
            before=before,
        )

    @app.get("/")
    def home(before: date | None = None):
        return listing(before, False)

    @app.get("/days")
    def days(before: date):
        return listing(before, True)

    @app.get("/story/{id}")
    def story(id: str):
        item = store.get_story(id) if len(id) <= 64 else None
        if not item:
            return render("notfound", 404)
        return render("story", story=item, detail=True)

    @app.get("/static/{filename}")
    def static(filename: str):
        if filename not in assets.values():
            return Response(status_code=404)
        return FileResponse(
            ROOT / "static" / filename,
            headers={"Cache-Control": "public, max-age=31536000, immutable"},
        )

    return app
