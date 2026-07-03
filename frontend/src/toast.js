// Lightweight global toast notifications — mirrors the pattern http.js
// already uses for "auth:unauthorized" (a CustomEvent any component can
// fire without needing a shared React context). One <ToastHost/> mounted
// at the app root listens and renders the stack.
let counter = 0;

export function showToast(message, type = "success") {
  window.dispatchEvent(new CustomEvent("app:toast", { detail: { id: ++counter, message, type } }));
}
