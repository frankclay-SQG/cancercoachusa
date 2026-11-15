// Holiday notice: shows on any page with a #holiday-notice dialog until it expires (after Christmas),
// once per visitor unless they haven't dismissed it.
(() => {
  const notice = document.querySelector("#holiday-notice");
  if (!notice || typeof notice.showModal !== "function") return;

  const expires = new Date(notice.dataset.expires);
  if (Number.isNaN(expires.getTime()) || Date.now() >= expires.getTime()) {
    notice.remove();
    return;
  }

  const storageKey = notice.dataset.storageKey || "ccusa-holiday-notice-2026";
  try {
    if (localStorage.getItem(storageKey) === "dismissed") return;
  } catch (_) { /* storage unavailable; show anyway */ }

  const close = () => {
    notice.close();
    try { localStorage.setItem(storageKey, "dismissed"); } catch (_) {}
  };

  notice.querySelectorAll("[data-holiday-close]").forEach((el) => el.addEventListener("click", close));
  notice.addEventListener("cancel", close);
  notice.addEventListener("click", (event) => {
    if (event.target !== notice) return;
    const r = notice.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) close();
  });

  notice.showModal();
})();
