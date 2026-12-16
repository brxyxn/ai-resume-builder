const theme = document.querySelector(".theme");
function applyTheme(dark) {
  document.documentElement.classList.toggle("night", dark);
  theme.setAttribute("aria-pressed", String(dark));
}
applyTheme(localStorage.getItem("theme") === "night");
theme.onclick = () => {
  const dark = !document.documentElement.classList.contains("night");
  applyTheme(dark);
  localStorage.setItem("theme", dark ? "night" : "day");
};

const filter = document.querySelector("select");
if (filter) {
  function displayStories() {
    let found = false;
    for (const section of document.querySelectorAll(".feed section")) {
      for (const card of section.querySelectorAll("article")) {
        card.hidden = !!filter.value && card.dataset.topic !== filter.value;
      }
      section.hidden = !section.querySelector("article:not([hidden])");
      if (!section.hidden) found = true;
    }
    document.querySelector("#no-matches").hidden = !filter.value || found;
  }
  filter.onchange = displayStories;
  document.addEventListener("htmx:afterSwap", displayStories);
  displayStories();
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest(".copy");
  if (!button) return;
  const label = button.querySelector("span");
  const url = new URL(button.dataset.url, location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    label.textContent = "Copied!";
    setTimeout(() => (label.textContent = "Copy link"), 1600);
  } catch {
    window.prompt("Copy this story link", url);
  }
});
