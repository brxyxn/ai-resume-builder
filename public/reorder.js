// A click opens a position picker. Only a drag from the grip captures scrolling.
export function reorderable(root, rows, commit) {
  if (rows.length < 2) return;
  const status = document.createElement("span");
  status.className = "moveStatus";
  status.setAttribute("role", "status");
  root.append(status);

  rows.forEach((row, from) => {
    const label = row.querySelector("b, .spacer");
    const grip = document.createElement("button");
    grip.type = "button";
    grip.className = "grip";
    grip.title = "Drag to reorder or choose a position";
    grip.setAttribute("aria-label", "Move " + label.textContent);
    grip.setAttribute("aria-haspopup", "dialog");
    label.before(grip);

    function move(to) {
      if (to !== from) commit(from, to);
      // The editor may have rebuilt every row. Find the new handle by position.
      const next = document.getElementById(root.id);
      const handle = next.querySelectorAll(".grip")[to];
      handle.focus({ preventScroll: true });
      handle.scrollIntoView({ block: "nearest" });
      next.querySelector(".moveStatus").textContent =
        label.textContent + " at position " + (to + 1) + " of " + rows.length;
    }

    let dragged = false;
    grip.onclick = (e) => {
      if (e.detail && dragged) return;
      choosePosition(root, rows, from, grip, move);
    };
    grip.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      dragged = false;
      track(
        e,
        rows,
        from,
        label,
        () => {
          dragged = true;
        },
        move,
      );
    };
  });
}

function choosePosition(root, rows, from, grip, move) {
  const picker = document.createElement("div");
  picker.popover = "auto";
  picker.className = "positionPicker";
  picker.setAttribute("role", "dialog");
  picker.setAttribute("aria-label", grip.getAttribute("aria-label"));
  picker.innerHTML = "<strong>Move to position</strong>";
  const options = rows.map((row, index) => {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent =
      index + 1 + ". " + row.querySelector("b, .spacer").textContent;
    if (index === from) option.setAttribute("aria-current", "true");
    option.onclick = () => {
      picker.hidePopover();
      move(index);
    };
    picker.append(option);
    return option;
  });
  const cancel = document.createElement("button");
  cancel.textContent = "Cancel";
  cancel.onclick = () => {
    picker.hidePopover();
    grip.focus();
  };
  picker.append(cancel);
  picker.onkeydown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancel.click();
    }
    const index = options.indexOf(e.target);
    if (index < 0 || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    options[index + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  };
  picker.ontoggle = (e) => {
    if (e.newState === "closed") picker.remove();
  };
  root.append(picker);
  picker.showPopover({ source: grip });
  options[from].focus();
}

function scrollParent(element) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (
      /(auto|scroll)/.test(getComputedStyle(node).overflowY) &&
      node.scrollHeight > node.clientHeight
    )
      return node;
  }
  return document.scrollingElement;
}

function track(start, rows, from, label, onDrag, move) {
  const grip = start.currentTarget;
  const id = start.pointerId;
  grip.setPointerCapture(id);
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const scroller = scrollParent(grip);
  let x = start.clientX,
    y = start.clientY;
  let ghost, frame, target;
  function cancel() {
    controller.abort();
    cancelAnimationFrame(frame);
    ghost?.remove();
    rows[from].classList.remove("moving");
    target?.classList.remove("insertBefore", "insertAfter");
    if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
  }
  // Keep the list stationary. Each row represents its final slot.
  function destination() {
    const hit = document.elementFromPoint(x, y);
    return rows.findIndex((row) => row.contains(hit));
  }
  function paint() {
    if (!grip.isConnected || !grip.getClientRects().length) return cancel();
    const index = destination();
    const bounds =
      scroller === document.scrollingElement
        ? { top: 0, bottom: innerHeight }
        : scroller.getBoundingClientRect();
    const top = Math.max(bounds.top, 0),
      bottom = Math.min(bounds.bottom, innerHeight);
    const edge = Math.min(64, (bottom - top) / 4);
    const speed =
      y < top + edge ? y - top - edge : Math.max(0, y - bottom + edge);
    // Stop at the list boundaries so a stationary pointer can still drop
    // on the first or last entry after a long scroll.
    const canScroll =
      speed < 0
        ? rows[0].getBoundingClientRect().top < top
        : rows.at(-1).getBoundingClientRect().bottom > bottom;
    if (target !== rows[index] || !ghost.textContent) {
      target?.classList.remove("insertBefore", "insertAfter");
      target = rows[index];
      ghost.textContent =
        index < 0
          ? "Outside list"
          : index + 1 + " / " + rows.length + " · " + label.textContent;
      if (target && index !== from)
        target.classList.add(index < from ? "insertBefore" : "insertAfter");
    }
    const left = Math.max(
      8,
      Math.min(innerWidth - ghost.offsetWidth - 8, x + 12),
    );
    ghost.style.transform = `translate(${left}px, ${Math.max(0, y - 48)}px)`;
    ghost.style.visibility = "visible";
    frame = null;
    if (speed && canScroll && index >= 0) {
      const previous = scroller.scrollTop;
      scroller.scrollTop += Math.sign(speed) * Math.ceil(Math.abs(speed) / 4);
      if (scroller.scrollTop !== previous) frame = requestAnimationFrame(paint);
    }
  }
  grip.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== id) return;
      x = e.clientX;
      y = e.clientY;
      if (!ghost) {
        if (Math.hypot(x - start.clientX, y - start.clientY) < 5) return;
        onDrag();
        ghost = document.createElement("div");
        ghost.className = "dragLabel";
        ghost.setAttribute("aria-hidden", "true");
        ghost.style.visibility = "hidden";
        (grip.closest("dialog") || document.body).append(ghost);
        rows[from].classList.add("moving");
      }
      if (!frame) frame = requestAnimationFrame(paint);
    },
    options,
  );
  grip.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerId !== id) return;
      x = e.clientX;
      y = e.clientY;
      const to = ghost ? destination() : -1;
      cancel();
      if (to >= 0 && to !== from) move(to);
    },
    options,
  );
  grip.addEventListener("lostpointercapture", cancel, options);
  grip.addEventListener("pointercancel", cancel, options);
  window.addEventListener("blur", cancel, options);
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    },
    { ...options, capture: true },
  );
}
