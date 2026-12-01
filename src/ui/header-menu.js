/**
 * The header's New ▾ menu: Blank map, From a template…, From a screenshot…. The items keep their own
 * click handlers (map-controls.js, templates.js, autobuild-panel.js); this only opens and closes it.
 */
import { byId } from "./dom.js";

export function initHeaderMenu() {
  const button = byId("new-menu");
  const menu = byId("new-menu-list");
  const items = () => [...menu.querySelectorAll('[role="menuitem"]')];

  const setOpen = (open) => {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };

  button.onclick = () => {
    setOpen(menu.hidden);
    if (!menu.hidden) items()[0].focus();
  };
  // Choosing an item closes the menu; the item's own handler (or file picker) still runs.
  menu.addEventListener("click", (event) => {
    if (event.target.closest('[role="menuitem"]')) setOpen(false);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !event.target.closest(".menu-wrap")) setOpen(false);
  });
  menu.addEventListener("keydown", (event) => {
    const list = items();
    const at = list.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      button.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      list[(at + step + list.length) % list.length].focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  });
  // The file-picker item is a label: let Enter/Space open its picker like a button.
  for (const label of menu.querySelectorAll("label[role='menuitem']")) {
    label.tabIndex = 0;
    label.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        label.click();
      }
    });
  }
}
