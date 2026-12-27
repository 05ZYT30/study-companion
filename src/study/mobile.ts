import { setIcon } from "obsidian";

// Keep the note's workspace leaf active while the conversation is visible.
export function studyPanel(content: HTMLElement, tablet: boolean) {
  const doc = content.ownerDocument, win = doc.defaultView;
  const panel = doc.body.createDiv({ cls: "sc-panel", attr: { role: "region", "aria-label": "Study Companion" } });
  panel.toggleClass("sc-tablet", tablet);
  const bar = panel.createDiv({ cls: "sc-bar" });
  const grip = bar.createDiv({ cls: "sc-grip" });
  grip.createSpan({ text: "Study Companion" });
  const history = bar.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "切换对话", "aria-expanded": "false" } });
  setIcon(history, "history");
  history.onclick = () => {
    const visible = panel.classList.toggle("sc-history");
    history.setAttribute("aria-expanded", String(visible));
  };
  const toggle = bar.createEl("button", { cls: "clickable-icon" });
  const close = bar.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "收起对话" } });
  setIcon(close, "chevron-down");
  panel.appendChild(content);
  const corner = tablet ? panel.createDiv({ cls: "sc-corner" }) : null;
  if (corner) setIcon(corner, "move-diagonal-2");
  let full = false, width = 420, height = 570, x: number, y: number;
  const viewport = win.visualViewport;
  const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));
  function layout() {
    const W = viewport?.width ?? win.innerWidth, H = viewport?.height ?? win.innerHeight;
    const w = tablet && !full ? Math.min(width, W) : W;
    const h = full || (!tablet && H < 600) ? H : Math.min(H, tablet ? height : Math.max(350, H * 0.56));
    const left = tablet ? clamp(x ?? W - w - 16, W - w) : 0;
    const top = tablet ? clamp(y ?? (H - h) / 2, H - h) : H - h;
    Object.assign(panel.style, {
      left: left + (viewport?.offsetLeft ?? 0) + "px", top: top + (viewport?.offsetTop ?? 0) + "px",
      width: w + "px", height: h + "px",
    });
    panel.toggleClass("sc-full", full);
    panel.toggleClass("sc-top", top < 1);
    panel.toggleClass("sc-short", h < 440);
  }
  function expand(value: boolean) {
    full = value;
    toggle.setAttribute("aria-label", full ? "还原" : "全屏");
    setIcon(toggle, full ? "minimize-2" : "maximize-2");
    layout();
  }
  function hide() {
    if (panel.contains(doc.activeElement)) (doc.activeElement as HTMLElement)?.blur();
    panel.hidden = true;
  }
  toggle.onclick = () => expand(!full);
  close.onclick = hide;
  function drag(handle: HTMLElement, resize: boolean) {
    handle.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0 || (tablet && full)) return;
      const rect = panel.getBoundingClientRect();
      const l = rect.left - (viewport?.offsetLeft ?? 0), t = rect.top - (viewport?.offsetTop ?? 0);
      handle.setPointerCapture(e.pointerId);
      handle.onpointermove = move => {
        if (!tablet || move.pointerId !== e.pointerId) return;
        const dx = move.clientX - e.clientX, dy = move.clientY - e.clientY;
        if (resize) {
          x = l; y = t;
          width = Math.min(Math.max(300, rect.width + dx), (viewport?.width ?? win.innerWidth) - x);
          height = Math.min(Math.max(340, rect.height + dy), (viewport?.height ?? win.innerHeight) - y);
        } else {
          x = clamp(l + dx, (viewport?.width ?? win.innerWidth) - rect.width);
          y = clamp(t + dy, (viewport?.height ?? win.innerHeight) - rect.height);
        }
        layout();
      };
      handle.onpointerup = up => {
        if (tablet || up.pointerId !== e.pointerId) return;
        const dy = up.clientY - e.clientY;
        if (dy < -32) expand(true);
        if (dy > 32) { if (full) expand(false); else hide(); }
      };
      handle.onlostpointercapture = () => { handle.onpointermove = handle.onpointerup = null; };
    };
  }
  drag(grip, false);
  if (corner) drag(corner, true);
  const away = (event: MouseEvent) => {
    if (tablet && !panel.hidden && !panel.contains(event.target as Node) &&
        (event.target as Element)?.closest?.(".workspace-leaf-content[data-type=markdown]") &&
        doc.getSelection()?.isCollapsed) hide();
  };
  doc.addEventListener("click", away, true);
  win.addEventListener("resize", layout);
  viewport?.addEventListener("resize", layout);
  viewport?.addEventListener("scroll", layout);
  expand(false);
  return {
    show() { panel.hidden = false; layout(); },
    destroy() {
      doc.removeEventListener("click", away, true);
      win.removeEventListener("resize", layout);
      viewport?.removeEventListener("resize", layout);
      viewport?.removeEventListener("scroll", layout);
      panel.remove();
    },
  };
}
