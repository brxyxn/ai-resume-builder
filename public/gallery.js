import {
  layouts,
  current,
  labels,
  extras,
  orderFor,
  heading,
} from "./layouts.js";
import { drawPages } from "./preview.js";
import { example } from "./resume.js";

const samples = {
  leadership:
    "President, Design Society | 2024 – 2025\n- Coordinated monthly critique sessions and a showcase for 80 students.\n- Paired first-year designers with volunteer mentors.\nVolunteer coordinator, Community Arts Week | 2024\n- Scheduled 25 volunteers across six workshops and organized materials for visiting artists.\n- Developed illustrated instructions for visitors using the print studio for the first time.",
  activities:
    "Community print studio | 2023 – 2025\n- Taught weekly screen printing classes for middle school students.\nStudent advisory board | 2024\n- Represented student feedback at monthly meetings with program staff.",
  projects:
    "Route planner | Spring 2025\n- Prototyped accessible transit maps with a team of four engineers.",
  awards:
    "Fellowship in accessible design | 2024\nDean’s innovation prize | 2023",
  research:
    "Human Interfaces Lab | 2022 – Present\n- Designed a study of screen reader navigation across mobile devices.\n- Analyzed interviews and task completion data from 42 participants.\n- Published the findings with an interdisciplinary research team.",
  certifications: "Accessibility fundamentals · Digital design",
  service: "Reviewer, Symposium on Inclusive Interfaces | 2024",
  teaching:
    "Interaction Design Studio | Fall 2024\n- Led two weekly labs and provided feedback on student portfolios.",
  publications:
    "Morgan, A. and Chen, S. (2024). Accessible navigation on small screens. Interaction Studies, 8, 45–59.",
  interests: "Printmaking, transit maps and inclusive technology",
  languages: "English (native), Spanish (fluent), French (conversational)",
  presentations: "Navigation for all · Interface Research Forum | 2024",
  grants: "Accessible Cities Research Grant | 2023",
  references: "Dr. Casey Park · Department of Design · casey@example.com",
};

function fictional(layout, template) {
  const student = /^(first|under|masters)/.test(layout.id);
  const academic = /^(post|phd)/.test(layout.id);
  return {
    ...example,
    template,
    layout: layout.id,
    title: student
      ? "Design student"
      : academic
        ? "Human-computer interaction researcher"
        : example.title,
    summary: layout.order.includes("summary")
      ? academic
        ? "Researcher studying how people navigate digital spaces using assistive technologies. Experienced in usability testing, mixed methods and accessible interaction design."
        : example.summary
      : "",
    education: [
      {
        school: "North Coast University",
        degree: academic
          ? "PhD in Human-Computer Interaction"
          : layout.id.startsWith("masters")
            ? "MS in Design"
            : "BA in Interaction Design",
        dates: layout.id.startsWith("first")
          ? "Expected 2029"
          : student
            ? "Expected 2027"
            : "2021",
      },
      {
        school: layout.id.startsWith("first")
          ? "Bayview High School"
          : "Westbridge College",
        degree: layout.id.startsWith("first")
          ? "High school diploma"
          : "Visual arts and design",
        dates: layout.id.startsWith("first")
          ? "2025"
          : student
            ? "2023"
            : "2017",
      },
    ],
    experience: student
      ? [
          {
            role: "Design intern",
            company: "Northline Studio",
            dates: "Summer 2025",
            location: "Boston, MA",
            description:
              "Tested an interactive prototype with six community partners.\nPresented accessibility findings and a revised navigation flow to the design team.",
          },
          {
            role: "Student assistant",
            company: "Campus Media Center",
            dates: "2024 – 2025",
            description:
              "Created a searchable asset library for 12 student groups.\nTrained new assistants on color correction and file preparation for print.\nDesigned an intake form that helped the team prioritize time-sensitive requests.",
          },
          {
            role: "Volunteer designer",
            company: "Harbor Public Library",
            dates: "2023 – 2024",
            description:
              "Designed a series of bilingual flyers for family reading events.\nWorked with librarians to test new signage and improve visitor wayfinding.",
          },
        ]
      : academic
        ? [
            {
              role: "Research associate",
              company: "Center for Inclusive Technology",
              dates: "2021 – 2022",
              description:
                "Evaluated digital public services with community members using assistive technology.\nCo-authored a guide to accessible design practices for municipal teams.",
            },
            {
              role: "Research intern",
              company: "Lakeview Mobility Lab",
              dates: "Summer 2020",
              description:
                "Built and tested a tactile map prototype for a transit accessibility study.",
            },
          ]
        : example.experience,
    sections: Object.fromEntries(
      layout.order
        .filter((k) => samples[k])
        .map((k) => [k, { body: samples[k] }]),
    ),
  };
}

const $ = (s) => document.querySelector(s);
export function gallery(
  r,
  open,
  apply,
  recommended = "All stages",
  personal = false,
) {
  let stage = recommended,
    theme = r.template,
    scroll = 0;
  const observer = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      if (target.firstElementChild && contentRect.width)
        target.firstElementChild.style.zoom = contentRect.width / 794;
    }
  });
  $("#modal").addEventListener("close", () => observer.disconnect(), {
    once: true,
  });
  function paper(frame, data, thumbnail) {
    const root = document.createElement("div");
    frame.replaceChildren(root);
    drawPages(root, data, thumbnail);
    root.style.zoom = frame.clientWidth / 794;
    observer.observe(frame);
  }
  function list() {
    observer.disconnect();
    open(
      "Choose a template",
      `<div id="gallery">
 <p>Explore Folio and 14 layouts adapted from MIT résumé samples. Your content stays intact.</p>
 <label>Where are you in your career?<select id="stage">${[...new Set(layouts.map((x) => x.stage))].map((s) => `<option>${s}</option>`).join("")}</select></label>
 <div id="cards"></div></div>`,
    );
    $("#stage").value = stage;
    function populate() {
      observer.disconnect();
      const cards = $("#cards");
      cards.replaceChildren();
      for (const item of layouts.filter(
        (x) => stage === "All stages" || x.stage === stage,
      )) {
        const card = document.createElement("button");
        card.className = "layoutCard";
        card.dataset.layout = item.id;
        card.setAttribute("aria-pressed", current(r) === item);
        card.innerHTML = `<div class="mat"><div class="paper" aria-hidden="true"></div></div><b>${item.name}</b><small>${current(r) === item ? "Current · " : ""}${item.stage}</small><span>${item.description}</span>`;
        if (recommended !== "All stages" && item.stage === recommended) {
          const badge = document.createElement("strong");
          badge.textContent = "Recommended for you";
          card.append(badge);
        }
        cards.append(card);
        paper(card.querySelector(".paper"), fictional(item, theme), true);
        card.onclick = () => {
          scroll = $("#modal").scrollTop;
          detail(item);
        };
      }
    }
    $("#stage").onchange = (e) => {
      stage = e.target.value;
      populate();
    };
    populate();
    $("#modal").scrollTop = scroll;
  }
  function detail(item) {
    observer.disconnect();
    open(
      item.name,
      `<div id="detail">
 <div class="actions"><button id="backGallery">← Templates</button><button class="primary" id="useLayout">Use template</button></div>
 <p>${item.stage} · ${item.description}</p>
 <div class="grid"><label>Preview<select id="sourceChoice"><option>Sample résumé</option><option>My résumé</option></select></label><label>Theme<select id="theme"><option>Classic</option><option>Modern</option><option>Compact</option></select></label></div>
 <div class="mat"><div class="paper"></div></div></div>`,
    );
    if (personal) $("#sourceChoice").selectedIndex = 1;
    $("#theme").value = theme;
    function draw() {
      theme = $("#theme").value;
      paper(
        $("#detail .paper"),
        $("#sourceChoice").selectedIndex
          ? { ...r, template: theme, layout: item.id }
          : fictional(item, theme),
        false,
      );
    }
    $("#theme").onchange = $("#sourceChoice").onchange = draw;
    $("#backGallery").onclick = () => {
      list();
      document
        .querySelector('[data-layout="' + item.id + '"]')
        .focus({ preventScroll: true });
    };
    $("#useLayout").onclick = () => {
      r.layout = item.id;
      r.template = theme;
      $("#modal").close();
      apply();
    };
    draw();
    $("#useLayout").focus();
  }
  list();
}

export function arrange(r, open, escape, apply) {
  const layout = current(r);
  open(
    "Manage sections",
    `<div id="arrange"><p>Move sections for this template. Empty sections stay hidden in the PDF.</p>
 <div id="sequence"></div><button id="restoreOrder">Use template order</button>
 <div class="actions"><label>Add a section<select id="extra"></select></label><button id="addExtra" class="primary">Add section</button></div></div>`,
  );
  function draw() {
    const order = orderFor(r);
    $("#sequence").innerHTML = order
      .map((key, i) => {
        const name = escape(heading(r, key));
        return `<div class="row"><span class="spacer">${name}</span><button aria-label="Move ${name} up" data-move="-1" ${i ? "" : "disabled"}>↑</button><button aria-label="Move ${name} down" data-move="1" ${i < order.length - 1 ? "" : "disabled"}>↓</button></div>`;
      })
      .join("");
    $("#sequence").onclick = (e) => {
      const move = Number(e.target.dataset.move);
      if (!move) return;
      const index = [...$("#sequence").children].indexOf(e.target.parentNode);
      const dest = index + move;
      order.splice(dest, 0, ...order.splice(index, 1));
      r.orders ??= {};
      r.orders[layout.id] = order;
      apply();
      draw();
      const row = $("#sequence").children[dest];
      (
        row.querySelector('[data-move="' + move + '"]:enabled') ||
        row.querySelector("button:enabled")
      ).focus();
    };
    const available = [...new Set([...layout.order, ...extras])].filter(
      (k) => extras.includes(k) && !order.includes(k),
    );
    $("#extra").innerHTML = available
      .map(
        (k) =>
          `<option value="${k}">${labels[k]}${layout.order.includes(k) ? " · Suggested" : ""}</option>`,
      )
      .join("");
    $("#addExtra").disabled = !available.length;
  }
  $("#restoreOrder").onclick = () => {
    if (r.orders) delete r.orders[layout.id];
    apply();
    draw();
  };
  $("#addExtra").onclick = () => {
    const key = $("#extra").value;
    if (r.hiddenFields?.[layout.id])
      r.hiddenFields[layout.id] = r.hiddenFields[layout.id].filter(
        (k) => k !== key,
      );
    r.sections ??= {};
    r.sections[key] = { title: labels[key], body: "" };
    $("#modal").close();
    apply(key);
  };
  draw();
}
