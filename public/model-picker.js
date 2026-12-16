// Keep the committed ID separate from the editable search query.
export function modelPicker(input, list, status, connect) {
  let ids = [],
    matches = [],
    selected = "",
    active = -1;
  function close() {
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    list.hidden = true;
    active = -1;
  }
  function highlight(index) {
    list.children[active]?.setAttribute("aria-selected", "false");
    active = index;
    const option = list.children[index];
    if (!option) return input.removeAttribute("aria-activedescendant");
    option.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  }
  function show() {
    const query = selected ? "" : input.value.trim().toLowerCase();
    matches = ids.filter((id) => id.toLowerCase().includes(query));
    list.replaceChildren(
      ...matches.map((id, i) => {
        const option = document.createElement("div");
        option.id = "model-option-" + i;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        option.textContent = id;
        option.onclick = () => choose(id);
        return option;
      }),
    );
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    status.textContent = matches.length
      ? matches.length + " available · ↑↓ to navigate, Enter to select"
      : "No matching models. Try another search.";
    highlight(selected ? matches.indexOf(selected) : 0);
  }
  function choose(id) {
    if (!ids.includes(id)) return;
    selected = input.value = id;
    connect.disabled = false;
    close();
    status.textContent = "Selected " + id;
    input.focus();
    input.select();
  }
  input.oninput = () => {
    selected = "";
    connect.disabled = true;
    show();
  };
  input.onclick = () => {
    if (selected) input.select();
    show();
  };
  list.onmousedown = (e) => e.preventDefault();
  input.onblur = () => {
    close();
    if (selected) status.textContent = "Selected " + selected;
    else if (ids.length) status.textContent = "Choose a model from the list.";
  };
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape" && !list.hidden) {
      e.preventDefault();
      close();
      status.textContent = selected
        ? "Selected " + selected
        : "Choose a model from the list.";
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (list.hidden) show();
      choose(matches[active]);
    } else if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      if (list.hidden) show();
      else if (matches.length)
        highlight(
          (active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
            matches.length,
        );
    }
  };
  return {
    setModels(models, current = "") {
      ids = models;
      selected = input.value = ids.includes(current) ? current : "";
      connect.disabled = !selected;
      close();
      list.replaceChildren();
      if (ids.length) {
        input.focus();
        if (selected) input.select();
        show();
        list.scrollIntoView({ block: "nearest" });
      }
    },
    value() {
      return selected && input.value === selected && ids.includes(selected)
        ? selected
        : "";
    },
  };
}
