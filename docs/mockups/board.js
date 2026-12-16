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
  const more = document.querySelector(".more");
  let expanded = false;
  function displayStories() {
    for (const section of document.querySelectorAll("section")) {
      for (const card of section.querySelectorAll("article")) {
        card.hidden = !!filter.value && card.dataset.topic !== filter.value;
      }
      section.hidden =
        (section.id === "older" && !expanded) || !section.querySelector("article:not([hidden])");
    }
    more.hidden = expanded || !document.querySelector("#older article:not([hidden])");
  }
  filter.onchange = displayStories;
  more.onclick = () => {
    expanded = true;
    displayStories();
    document.querySelector("#older a").focus();
  };
  displayStories();
} else {
  const key = new URLSearchParams(location.search).get("story");
  const cards = [...document.querySelectorAll("article")];
  const current = cards.find((card) => card.id === key) || cards[0];
  cards.forEach((card) => (card.hidden = card !== current));
  document.title = current.querySelector("h1").textContent + " · simplifAId";
}

for (const button of document.querySelectorAll(".copy")) {
  const label = button.querySelector("span");
  label.setAttribute("aria-live", "polite");
  button.onclick = async () => {
    const url = new URL(button.dataset.url, location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      label.textContent = "Copied!";
      setTimeout(() => (label.textContent = "Copy link"), 1600);
    } catch {
      window.prompt("Copy this story link", url);
    }
  };
}
