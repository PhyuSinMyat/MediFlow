// Lightweight global toast notifications — mirrors the pattern http.js
// already uses for "auth:unauthorized" (a CustomEvent any component can
// fire without needing a shared React context). One <ToastHost/> mounted
// at the app root listens and renders the stack.
let counter = 0;

// `action` is optional: { label, onClick } — renders a small button inside
// the toast (e.g. "Undo") and keeps the toast visible a bit longer so
// there's actually time to click it. Existing showToast(message, type)
// calls elsewhere in the app are unaffected — action is undefined for them.
export function showToast(message, type = "success", action) {
  window.dispatchEvent(new CustomEvent("app:toast", { detail: { id: ++counter, message, type, action } }));
}
