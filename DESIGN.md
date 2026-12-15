---
name: simplifAId news
reference: Ghost
analyzedBy: getdesign.md
source: "https://getdesign.md/design-md/ghost"
license: "getdesign.md License — https://getdesign.md/license"
---

# simplifAId news

This is the project’s adaptation of the [Ghost design reference](https://getdesign.md/ghost/design-md).
The reference is independent of Ghost. Keep the simplifAId name and spark mark.

## Reading order

Start with the publication date, a plain headline and a single line explaining
the daily digest. The board should be visible on the first screen. On wide
screens, reserve roughly two thirds of the frame for the briefing. On phones,
put the latest links in a horizontally scrolling strip above the summaries.
Keep page scrolling vertical outside the strip.

A story answers three questions in order. What happened? Why should I care?
Where can I check it? Show the source count on each card. Expand the source
list on a shared story page. Preserve visible outlet names and link labels.

## Visual decisions

- Self-host Inter Variable. Set the board title at 700 weight, up to 96px
  with optical size 32. Scale to 48px on the smallest screens. Use 16px body
  copy on cards and a larger lead on story pages.
- Keep the top white with a dark green-black title (#112220). Set the date
  in deep blue on pale blue (#e6f5ff). Place the near-black news board (#15171a) across
  the transition to slate (#e2e8f0). Use navy (#0f172a) for the footer
  and the explanation on the story page.
- In dark mode, use a continuous charcoal body (#101216) behind the
  near-black board (#07090b). Keep the slate transition in light mode only.
- Use #0095f6 for the brand spark, live indicator, Models artwork, footer
  wordmark, story emphasis and closing action. Pair filled blue buttons with
  #15171a text. Use #0066ac for small blue text on light backgrounds and
  #55baff for hover and focus on dark panels.
- Keep colored topic artwork decorative. The written
  topic and icon should still identify each story with images disabled.
- Use 16px corners for the board, 8px for articles and 6px for everyday
  controls. Keep the top action compact. Keep keyboard focus visible.
- Theme switching should preserve hierarchy, including dark-mode contrast.
  Never rely on color alone to indicate a control or a source.

The reference implementation lives in [docs/mockups](docs/mockups/home.html).
Use its CSS variables for the production theme once the design is approved.
The bundled [Inter license](docs/mockups/Inter-LICENSE.txt) covers the font.
