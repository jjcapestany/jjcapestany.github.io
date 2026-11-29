/** DOM helpers. */

export const byId = (id) => document.getElementById(id);

/** PointerEvent.button values. */
export const MOUSE = { left: 0, middle: 1, right: 2 };

/** Creates an element, assigns properties (textContent, className, onclick...) and appends children. */
export function createElement(tag, props = {}, children = []) {
  const element = document.createElement(tag);
  Object.assign(element, props);
  for (const child of children) element.append(child);
  return element;
}

const TOAST_MS = 2600;
let toastTimer;

/** Shows a short message at the bottom of the screen. */
export function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), TOAST_MS);
}

/** Marks the buttons in `container` active when `isActive(button)` is true. */
export function setActiveButtons(container, isActive) {
  for (const button of container.children) button.classList.toggle("active", isActive(button));
}
