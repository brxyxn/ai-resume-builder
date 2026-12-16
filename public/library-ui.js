import { independent, removeCopy, tailor } from "./library.js";
import { current } from "./layouts.js";
import { drawPages } from "./preview.js";

const $ = (selector) => document.querySelector(selector);

function plainText(resume) {
  // Render without pagination so running headers and page numbers aren't copied.
  const root = document.createElement("div");
  drawPages(root, resume, true);
  return Array.from(
    root.querySelectorAll("article > :not(hr, footer)"),
    (node) => {
      const parts = Array.from(node.childNodes, (part) =>
        part.nodeType === Node.TEXT_NODE
          ? part.textContent
          : Array.from(part.childNodes, (child) => child.textContent).join(
              "\n",
            ),
      );
      return (
        (node.matches("li") ? "• " : "") +
        parts.filter(Boolean).join(node.matches("section") ? "\n" : " · ")
      );
    },
  ).join("\n");
}

export function libraryUI({ read, open, select, save, escape, icon }) {
  function create(forJob = true, source = 0) {
    const library = read();
    open(
      forJob ? "Tailor for a job" : "Duplicate résumé",
      `
      <form id="createCopy">
        <label>Start from<select id="copySource"></select></label>
        <label>Résumé name<input id="copyName" required maxlength="70" placeholder="e.g. Product designer"></label>
        <p>Content, layout and ATS baseline carry over. The job description and review start empty.</p>
        <button class="primary">${forJob ? "Create and open Job match" : "Create copy"}</button>
      </form>`,
    );
    library.documents.forEach((resume, index) => {
      $("#copySource").add(
        new Option(index ? resume.name : "Base profile", index),
      );
    });
    $("#copySource").value = source;
    const name = $("#copyName");
    if (!forJob)
      name.value = library.documents[source].name.slice(0, 63) + " · Copy";
    name.focus();
    name.select();
    name.oninput = () => name.setCustomValidity("");
    $("#createCopy").onsubmit = (event) => {
      event.preventDefault();
      if (!name.value.trim()) {
        name.setCustomValidity("Enter a résumé name.");
        name.reportValidity();
        return;
      }
      tailor(library, Number($("#copySource").value), name.value.trim());
      select(library.active, forJob);
    };
  }

  function show() {
    const library = read();
    const { documents, active } = library;
    const resume = documents[active];
    open(
      "My résumés",
      `
      <div id="collection">
        <p>Start each application from your base profile or another résumé. Edits stay with the document you open.</p>
        <button class="primary" id="createTailored">${icon("plus")}Tailor for a job</button>
        <div id="documents"></div>
        <div class="docTools">
          ${
            active
              ? `<form id="renameForm">
            <label>Current résumé name<input id="name" maxlength="70" value="${escape(resume.name)}"></label>
            <button class="outline" id="update">Save name</button>
          </form>`
              : ""
          }
          <button id="duplicate">${icon("files")}Duplicate</button>
          <button id="textView">${icon("file-text")}View text</button>
          ${active ? '<button id="promote">Update base from this résumé</button>' : ""}
        </div>
      </div>`,
    );
    $("#documents").innerHTML = documents
      .map(
        (doc, index) =>
          `<div class="docRow">
        <button data-document="${index}" ${index === active ? 'aria-current="true"' : ""}>
          <span><b>${index ? escape(doc.name) : "Base profile"}</b>
          <small>${index ? current(doc).name + " · " + doc.template : "Edit for future applications"}</small></span>
          ${index === active ? icon("check") : icon("arrow-right")}
        </button>
        ${index ? `<button data-delete-copy="${index}" aria-label="Delete ${escape(doc.name)}">${icon("trash-2")}</button>` : ""}
      </div>`,
      )
      .join("");
    $("#documents").onclick = (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.document !== undefined)
        return select(Number(button.dataset.document));
      const index = Number(button.dataset.deleteCopy);
      if (
        !confirm(
          `Delete “${documents[index].name}” and its job details? This cannot be undone.`,
        )
      )
        return;
      removeCopy(library, index);
      select(library.active);
    };
    $("#createTailored").onclick = () => create();
    $("#duplicate").onclick = () => create(false, active);
    $("#textView").onclick = () => {
      open(
        "Résumé text",
        '<textarea id="resumeText" aria-label="Résumé text" rows="14" readonly></textarea><button id="backLibrary">← My résumés</button>',
      );
      $("#resumeText").value = plainText(resume);
      $("#resumeText").select();
      $("#backLibrary").onclick = show;
    };
    if (!active) return;
    $("#renameForm").onsubmit = (event) => {
      event.preventDefault();
      resume.name = $("#name").value.trim() || "Untitled résumé";
      save();
      $("#modal").close();
    };
    $("#promote").onclick = () => {
      if (
        !confirm(
          "Replace your base profile with this résumé’s content and layout? Job details are excluded. Existing copies stay unchanged.",
        )
      )
        return;
      library.documents[0] = independent(resume);
      save();
      $("#modal").close();
    };
  }
  $("#rename").onclick = $("#library").onclick = show;
  $("#tailor").onclick = () => create();
  return { create };
}
