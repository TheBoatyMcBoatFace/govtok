// Cloudflare Turnstile: single loader + safe per-widget controller
let _loadedPromise = null;

export function loadTurnstile(params = "render=explicit") {
  if (_loadedPromise) return _loadedPromise;

  _loadedPromise = new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);

    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?" + params;
    s.async = true;
    s.defer = true;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => reject(new Error("Turnstile failed to load"));
    document.head.appendChild(s);
  });

  return _loadedPromise;
}

export async function createTurnstileWidget({
  el,                 // CSS selector or HTMLElement
  sitekey,            // e.g. '0x4AAAA…'
  appearance,         // 'execute' for invisible; omit for explicit
  action, cdata, theme = "auto", size
}) {
  const root = (typeof el === "string") ? document.querySelector(el) : el;
  if (!root) throw new Error("turnstile: element not found: " + el);
  if (!sitekey) throw new Error("turnstile: missing sitekey");

  const ts = await loadTurnstile();

  let token = "";
  let expAt = 0;
  let executing = false;
  let widgetId = null;

  const waiters = new Set();
  const resolveWaiters = () => { for (const w of Array.from(waiters)) w(token); };
  function waitForToken(timeoutMs = 5000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { waiters.delete(resolve); resolve(""); }, timeoutMs);
      waiters.add((tok) => { clearTimeout(t); waiters.delete(resolve); resolve(tok); });
    });
  }

  function render() {
    widgetId = ts.render(root, {
      sitekey, appearance, action, cdata, theme, size,
      callback: (t) => { token = t || ""; expAt = Date.now() + 90_000; executing = false; resolveWaiters(); },
      "expired-callback": () => { token = ""; expAt = 0; executing = false; },
      "error-callback":   () => { token = ""; expAt = 0; executing = false; }
    });
  }

  render();

  async function ensureFresh() {
    // token still good
    if (token && Date.now() < expAt) return token;

    // another call is already executing; wait for it
    if (executing) return await waitForToken(7000);

    // reset before executing to avoid "already executing" warnings
    executing = true;
    try { ts.reset?.(widgetId); } catch {}

    try {
      await ts.execute(widgetId);                 // will trigger callback
      if (!token) token = await waitForToken(7000);
    } catch {
      executing = false;
      token = ""; expAt = 0;
    }
    return token;
  }

  function reset() {
    token = ""; expAt = 0; executing = false;
    try { ts.reset?.(widgetId); } catch {}
  }

  function destroy() {
    try { ts.remove?.(widgetId); } catch {}
  }

  return { id: widgetId, getToken: () => token, ensureFresh, reset, destroy };
}
