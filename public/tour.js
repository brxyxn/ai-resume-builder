const $ = (selector) => document.querySelector(selector);

const stops = [
  [
    "#library",
    "Your profile and résumés",
    "Edit your base profile in My résumés. Choose Tailor for a job to work on a separate copy for each application.",
  ],
  [
    "#templates",
    "Choose a layout",
    "Browse templates by career stage. Preview your own content, choose a theme and use Manage sections to change the order.",
  ],
  [
    '[data-tab="job"]',
    "Match a position",
    "Paste the job description in Job match. AI review compares it with your résumé and gives you suggestions to work through at your own pace.",
  ],
  [
    '[data-rewrite="summary"]',
    "Improve your writing",
    "Connect a model in Preferences. On a working copy, improve your summary or describe a missing responsibility under a position. Review each suggestion before accepting it.",
  ],
  [
    '[data-tab="ats"]',
    "Check ATS readiness",
    "Review the content checks and jump to fields that need work. Imported résumés show how your score has changed since upload.",
  ],
  [
    "#pdf",
    "Export your résumé",
    "Check the preview, then choose Export PDF. In the print dialog, choose Save as PDF, A4 paper and no margins.",
  ],
];

export function workspaceTour({ open, displayTab, togglePreview, toast }) {
  const invite = $("#tourInvite");
  const dialog = $("#tour");
  const card = $("#tourCard");
  const content = $("#content");
  const modal = $("#modal");
  let eligible = false,
    offered = false,
    actions = 0,
    timer;
  let step, previous;

  function offer() {
    if (!eligible || offered || actions < 2 || modal.open || dialog.open)
      return;
    offered = true;
    invite.hidden = false;
  }

  function action() {
    if (!eligible || offered || dialog.open) return;
    actions++;
    // Let the click following a field change finish before moving the layout.
    clearTimeout(timer);
    timer = setTimeout(offer, 300);
  }
  modal.addEventListener("close", offer);
  document.addEventListener("change", (event) => {
    if (
      event.target.matches("#edit [data-path], #posting") &&
      event.target.value.trim()
    )
      action();
  });

  function position() {
    if (!dialog.open) return;
    const target = $(stops[step][0]);
    if (content.contains(target))
      target.scrollIntoView({ block: "center", behavior: "instant" });
    const rect = target.getBoundingClientRect();
    const width = dialog.clientWidth,
      height = dialog.clientHeight;
    const box = $("#spotlight").style;
    box.left = rect.left - 4 + "px";
    box.top = rect.top - 4 + "px";
    box.width = rect.width + 8 + "px";
    box.height = rect.height + 8 + "px";
    // Narrow the card beside the target on short landscape screens.
    const sideWidth = Math.max(rect.left, width - rect.right) - 32;
    card.style.maxWidth =
      height < 500 && sideWidth >= 265 ? sideWidth + "px" : "";
    const center = rect.left + rect.width / 2;
    const left = Math.max(
      10,
      Math.min(center - card.offsetWidth / 2, width - card.offsetWidth - 10),
    );
    const below = height - rect.bottom;
    const above = rect.top;
    const room = card.offsetWidth + 30;
    const side =
      width - rect.right >= room
        ? rect.right + 18
        : rect.left >= room
          ? rect.left - card.offsetWidth - 18
          : null;
    card.style.maxHeight =
      Math.max(100, (side ? height : Math.max(above, below)) - 30) + "px";
    card.style.left = (side ?? left) + "px";
    card.style.top =
      (side
        ? Math.max(10, Math.min(rect.top, height - card.offsetHeight - 10))
        : below >= above
          ? rect.bottom + 18
          : rect.top - card.offsetHeight - 18) + "px";
  }

  function show(index) {
    step = index;
    const [, title, copy] = stops[index];
    $("#section-summary").open = index === 3 || previous.summary;
    $("#tourProgress").textContent = `Step ${index + 1} of ${stops.length}`;
    $("#tourTitle").textContent = title;
    $("#tourCopy").textContent = copy;
    $("#tourBack").disabled = index === 0;
    $("#tourNext").textContent = index === stops.length - 1 ? "Finish" : "Next";
    if (!dialog.open) dialog.showModal();
    if (index !== 3) content.scrollTop = 0;
    card.scrollTop = 0;
    position();
    $("#tourNext").focus({ preventScroll: true });
  }

  function start() {
    offered = true;
    invite.hidden = true;
    previous = {
      expanded: document.body.classList.contains("expanded"),
      tab: $("[data-tab][aria-pressed=true]").dataset.tab,
      scroll: content.scrollTop,
      summary: $("#section-summary").open,
    };
    if (previous.expanded) togglePreview();
    displayTab("edit");
    show(0);
  }

  $("#tourStart").onclick = start;
  $("#tourLater").onclick = () => {
    invite.hidden = true;
    toast("You can start the tour from Help.");
    $("#help").focus();
  };
  $("#tourDismiss").onclick = () => {
    invite.hidden = true;
    $("#help").focus();
  };
  $("#help").onclick = () => {
    open(
      "Help",
      `<p>Take a six-step tour of Folio. Your résumé stays unchanged and the tour makes no AI requests.</p>
      <button class="primary" id="replayTour">Take the workspace tour</button>
      <h3>Where are my résumés?</h3>
      <p>Open My résumés to switch copies or edit your base profile. Session-only edits disappear when you reload.</p>
      <h3>How do I connect AI or save my work?</h3>
      <p>Open Preferences to configure an AI provider or choose how to save your workspace in this browser.</p>`,
    );
    $("#replayTour").onclick = () => {
      modal.close();
      start();
    };
  };
  $("#tourNext").onclick = () =>
    step === stops.length - 1 ? dialog.close() : show(step + 1);
  $("#tourBack").onclick = () => show(step - 1);
  $("#tourSkip").onclick = () => dialog.close();
  dialog.onclose = () => {
    $("#section-summary").open = previous.summary;
    displayTab(previous.tab);
    if (previous.expanded) togglePreview();
    content.scrollTop = previous.scroll;
    $("#help").focus({ preventScroll: true });
  };
  window.addEventListener("resize", position);
  return {
    action,
    enterWorkspace() {
      eligible = true;
    },
    leaveWorkspace() {
      clearTimeout(timer);
      eligible = false;
      actions = 0;
      invite.hidden = true;
    },
  };
}
