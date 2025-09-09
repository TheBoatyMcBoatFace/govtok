import { createTurnstileWidget } from "/assets/js/turnstile.js";

document.addEventListener("DOMContentLoaded", async () => {
  const form = document.getElementById("footer-subscribe");
  if (!form) return;

  const email = document.getElementById("footer-email");
  const zip   = document.getElementById("footer-zip");
  const msg   = document.getElementById("footer-subscribe-msg");
  const btn   = form.querySelector('button[type="submit"]');
  form.setAttribute("method", "post");

  const ok  = (t)=>{ if(!msg) return; msg.classList.remove("err"); msg.classList.add("ok");  msg.textContent = t; };
  const err = (t)=>{ if(!msg) return; msg.classList.remove("ok");  msg.classList.add("err"); msg.textContent = t; };
  const validEmail = (s)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s||"").trim());

  const sitekey = (window.__TS_SITEKEY || "").trim();
  if (!sitekey) { err("Verification unavailable. Try again later."); return; }

  // Invisible widget. We mint/refresh on submit via ensureFresh().
  const widget = await createTurnstileWidget({
    el: "#footer-turnstile",
    sitekey,
    appearance: "execute",
    action: "subscribe_footer"
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (msg) msg.textContent = "";

    const emailVal = (email?.value || "").trim();
    const zipVal   = (zip?.value   || "").trim();
    if (!validEmail(emailVal)) { err("Please enter a valid email address."); email?.focus(); return; }

    const token = await widget.ensureFresh();
    if (!token) { err("Please complete the verification."); widget.reset(); return; }

    const utm = {};
    try { Object.assign(utm, JSON.parse(sessionStorage.getItem("utm") || "{}")); } catch {}

    if (btn) btn.disabled = true;
    try {
      const payload = {
        email: emailVal,
        zip: zipVal,
        utm,
        signup_url: window.location.href,
        referrer: document.referrer || "",
        "cf-turnstile-response": token
      };

      const r = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (r.ok) {
        ok("Thanks! You’re on the list.");
        form.reset();
        widget.reset();
      } else {
        let msgText = "Couldn’t subscribe. Double-check your email and try again.";
        try { const j = await r.json(); msgText = j?.error || msgText; } catch {}
        err(msgText);
        widget.reset();
      }
    } catch {
      err("Network error. Please try again.");
      widget.reset();
    } finally {
      if (btn) btn.disabled = false;
    }
  });
});
