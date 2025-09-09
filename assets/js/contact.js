import { createTurnstileWidget } from "/assets/js/turnstile.js";

document.addEventListener("DOMContentLoaded", async () => {
  const form   = document.getElementById("contactForm");
  const status = document.getElementById("contactStatus");
  if (!form) return;

  const setStatus = (m, ok = true) => {
    if (!status) return;
    status.textContent = m;
    status.classList.toggle("text-secondary", ok);
    status.classList.toggle("text-error", !ok);
  };

  const sitekey = (window.__TS_SITEKEY || "").trim();
  if (!sitekey) { setStatus("Verification unavailable. Try later.", false); return; }

  // Explicit widget (visible checkbox). We execute on submit.
  const widget = await createTurnstileWidget({
    el: "#cf-turnstile",
    sitekey,
    action: "contact_form"
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus("Sending…", true);

    const token = await widget.ensureFresh();
    if (!token) {
      setStatus("Please complete the verification.", false);
      widget.reset();
      return;
    }

    const fd = new FormData(form);
    const payload = {
      name:    (fd.get("name")    || "").toString().trim(),
      email:   (fd.get("email")   || "").toString().trim(),
      topic:   (fd.get("topic")   || "").toString().trim(),
      message: (fd.get("message") || "").toString().trim(),
      "cf-turnstile-response": token
    };

    try {
      const res  = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data?.error || "Sorry—something went wrong.", false);
        widget.reset();
        return;
      }

      setStatus("Thanks! Your message was sent.", true);
      form.reset();
      widget.reset();
    } catch {
      setStatus("Network error—please try again.", false);
      widget.reset();
    }
  });
});
