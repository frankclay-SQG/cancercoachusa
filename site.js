const COOKIE_CONSENT_KEY = "ccusa_cookie_consent";

function readConsent() {
  try {
    return JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY) || "null");
  } catch {
    return null;
  }
}

function saveConsent(preferences) {
  localStorage.setItem(
    COOKIE_CONSENT_KEY,
    JSON.stringify({
      essential: true,
      analytics: Boolean(preferences.analytics),
      marketing: Boolean(preferences.marketing),
      updatedAt: new Date().toISOString(),
    }),
  );
}

function closeCookieBanner() {
  document.querySelector(".cookie-consent")?.remove();
}

function renderCookieSettingsButton() {
  if (!readConsent() || document.querySelector(".cookie-settings-button")) return;

  const button = document.createElement("button");
  button.className = "cookie-settings-button";
  button.type = "button";
  button.textContent = "Cookie Settings";
  button.addEventListener("click", () => {
    button.remove();
    renderCookieBanner({ force: true, showPreferences: true });
  });
  document.body.append(button);
}

function renderCookieBanner(options = {}) {
  const consent = readConsent();
  if (consent && !options.force) {
    renderCookieSettingsButton();
    return;
  }

  const banner = document.createElement("section");
  banner.className = "cookie-consent";
  banner.setAttribute("aria-label", "Cookie consent");
  banner.innerHTML = `
    <div class="cookie-consent-copy">
      <p class="eyebrow">Privacy choices</p>
      <h2>Cookie Preferences</h2>
      <p>
        Cancer Coach USA uses essential cookies for site function. With your
        permission, we may also use non-essential cookies for analytics and
        communication improvements. You can accept, reject, or customize those
        non-essential cookies.
      </p>
    </div>
    <div class="cookie-consent-actions">
      <button type="button" data-cookie-action="accept-all">Accept All</button>
      <button type="button" data-cookie-action="essentials">Essentials Only</button>
      <button type="button" data-cookie-action="manage">Manage Choices</button>
    </div>
    <form class="cookie-preferences" hidden>
      <label><input type="checkbox" checked disabled> Essential cookies, always active for basic site function.</label>
      <label><input name="analytics" type="checkbox"> Analytics cookies to understand page usage.</label>
      <label><input name="marketing" type="checkbox"> Communication cookies to improve outreach and campaign relevance.</label>
      <button type="submit">Save Choices</button>
    </form>
  `;
  document.body.append(banner);

  const preferences = banner.querySelector(".cookie-preferences");
  if (consent) {
    preferences.elements.analytics.checked = Boolean(consent.analytics);
    preferences.elements.marketing.checked = Boolean(consent.marketing);
  }
  if (options.showPreferences) preferences.hidden = false;

  banner.querySelector('[data-cookie-action="accept-all"]').addEventListener("click", () => {
    saveConsent({ analytics: true, marketing: true });
    closeCookieBanner();
    renderCookieSettingsButton();
  });
  banner.querySelector('[data-cookie-action="essentials"]').addEventListener("click", () => {
    saveConsent({ analytics: false, marketing: false });
    closeCookieBanner();
    renderCookieSettingsButton();
  });
  banner.querySelector('[data-cookie-action="manage"]').addEventListener("click", () => {
    preferences.hidden = !preferences.hidden;
  });
  preferences.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    saveConsent({
      analytics: formData.get("analytics") === "on",
      marketing: formData.get("marketing") === "on",
    });
    closeCookieBanner();
    renderCookieSettingsButton();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  renderCookieBanner();
});

// CCU-60 START: out-of-office notice for Dr. Dani.
// Stops showing by itself at midnight Eastern on Jan 4, 2027. Delete this block (START to END) on or after that date.
(() => {
  const RETURNS_DEC_28 = Date.parse("2026-12-28T00:00:00-05:00");
  const EXPIRES = Date.parse("2027-01-04T00:00:00-05:00");
  const now = Date.now();
  if (now >= EXPIRES) return;

  const beforeDec28 = now < RETURNS_DEC_28;
  // Each message is remembered separately, so closing the first doesn't hide the New Year's one.
  const storageKey = beforeDec28 ? "ccusa-ooo-dec-2026" : "ccusa-ooo-new-year-2027";
  const title = beforeDec28 ? "Dr. Dani is out of the office" : "Dr. Dani's New Year's schedule";
  const message = beforeDec28
    ? `<p>Dr. Dani is out of the office until <strong>Monday, December 28, 2026</strong>.</p>
       <p>She will also be out for New Year's weekend, starting Friday, January 1, and returns
       <strong>Monday, January 4, 2027</strong>.</p>`
    : `<p>Dr. Dani will be out of the office for New Year's weekend, starting Friday, January 1, and returns
       <strong>Monday, January 4, 2027</strong>.</p>`;

  function showNotice() {
    try {
      if (localStorage.getItem(storageKey) === "dismissed") return;
    } catch { /* storage unavailable; show anyway */ }

    const notice = document.createElement("dialog");
    if (typeof notice.showModal !== "function") return;
    notice.className = "holiday-notice";
    notice.id = "out-of-office-notice";
    notice.setAttribute("aria-labelledby", "out-of-office-title");
    notice.innerHTML = `
      <div class="holiday-notice-ribbon" aria-hidden="true"></div>
      <p class="holiday-notice-eyebrow">Holiday hours</p>
      <h2 id="out-of-office-title">${title}</h2>
      ${message}
      <div class="holiday-notice-actions">
        <button type="button" class="button holiday-notice-close" data-ooo-close>Got it</button>
      </div>
      <button type="button" class="holiday-notice-x" aria-label="Close out-of-office notice" data-ooo-close>&times;</button>
    `;
    notice.addEventListener("click", (event) => {
      if (event.target === notice) {
        const r = notice.getBoundingClientRect();
        const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
        if (!inside) notice.close();
      } else if (event.target.closest("[data-ooo-close]")) {
        notice.close();
      }
    });
    notice.addEventListener("close", () => {
      try { localStorage.setItem(storageKey, "dismissed"); } catch { /* may show again next visit */ }
      notice.remove();
    });
    document.body.append(notice);
    notice.showModal();
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Meetup and Meetings pages have their own holiday notice; wait for it to close first.
    const open = document.querySelector("dialog[open]");
    if (open) open.addEventListener("close", showNotice, { once: true });
    else showNotice();
  });
})();
// CCU-60 END
