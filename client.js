const boot = JSON.parse(document.getElementById("initial").textContent),
  t = boot.t;
const languagePicker = document.querySelector("#language-picker"),
  menuButton = document.querySelector("#menu");
menuButton?.addEventListener("click", (e) => {
  const n = document.querySelector(".nav");
  n.classList.toggle("open");
  e.currentTarget.setAttribute("aria-expanded", n.classList.contains("open"));
  if (languagePicker) languagePicker.open = false;
});
document.addEventListener?.("click", (e) => {
  if (languagePicker && !languagePicker.contains(e.target)) languagePicker.open = false;
});
document.addEventListener?.("keydown", (e) => {
  if (e.key === "Escape") {
    if (languagePicker?.open) {
      languagePicker.open = false;
      languagePicker.querySelector("summary").focus();
    }
    const n = document.querySelector(".nav");
    if (n?.classList.contains("open")) {
      n.classList.remove("open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.focus();
    }
  }
});
const revealService = () => {
  const id = location.hash?.slice(1);
  if (!/^service-[1-9]$/.test(id || "")) return;
  const detail = document.getElementById(id);
  if (detail?.matches(".service-detail")) detail.open = true;
};
revealService();
globalThis.addEventListener?.("hashchange", revealService);
const f = document.querySelector("#enquiry");
if (f) {
  const channels = ["email", "phone", "whatsapp", "telegram", "wechat"];
  const validateContacts = () => {
    const email = f.elements.email,
      preferred = f.elements.preferredContact;
    email.setCustomValidity(channels.some((k) => f.elements[k].value.trim()) ? "" : t.contactHint);
    preferred.setCustomValidity(!preferred.value || f.elements[preferred.value].value.trim() ? "" : t.preferredHint);
  };
  f.addEventListener("input", validateContacts);
  f.addEventListener("change", validateContacts);
  validateContacts();
}
if (f)
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!f.reportValidity()) return;
    const b = f.querySelector("button"),
      s = document.querySelector("#status");
    b.disabled = true;
    s.textContent = "…";
    try {
      const data = Object.fromEntries(new FormData(f));
      data.lang = boot.lang;
      data.type = boot.type;
      data.consent = f.elements.consent.checked;
      const r = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (r.status === 429) {
        s.textContent = t.tooManyRequests;
        return;
      }
      if (!r.ok) throw Error();
      s.textContent = t.sent;
      f.reset();
    } catch {
      s.textContent = t.failed;
    } finally {
      b.disabled = false;
    }
  });
if (document.querySelector("#search"))
  document.querySelector("#search").addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    let n = 0;
    document.querySelectorAll(".project-card").forEach((c) => {
      c.hidden = !(c.dataset.search || c.textContent).toLowerCase().includes(q);
      if (!c.hidden) n++;
    });
    document.querySelector("#noresults").hidden = n > 0;
  });

// Home film: pick the vertical clip on phones and the wide one elsewhere (Safari ignores <source media>), then play.
(() => {
  const v = document.querySelector(".hero-video");
  if (!v || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const phone = matchMedia("(max-width: 720px)");
  const pick = () => {
    const src = phone.matches ? v.dataset.srcPhone : v.dataset.srcWide;
    if (src && v.getAttribute("src") !== src) {
      v.src = src;
      v.play?.().catch(() => {});
    }
  };
  pick();
  phone.addEventListener?.("change", pick);
})();
