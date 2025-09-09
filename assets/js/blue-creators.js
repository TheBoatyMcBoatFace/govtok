// assets/js/blue-creators.js
// - Hydrates TikTok profile embeds for .tt-embed[data-handle]
// - Provides simple search + tag filtering for creator cards
// - Loads TikTok embed.js exactly once when needed

// ---- carousels: arrow buttons + snap scrolling on mobile ----
function setupCarousels() {
  $$('#creator-directory [data-carousel]').forEach(block => {
    const viewport = $('.cards-viewport', block);
    const track    = $('.cards-track', block);
    const prevBtn  = $('.carousel-btn.prev', block);
    const nextBtn  = $('.carousel-btn.next', block);
    if (!viewport || !track || !prevBtn || !nextBtn) return;

    const isMobile = () => window.matchMedia('(max-width: 640px)').matches;

    function updateButtons() {
      if (!isMobile()) { prevBtn.disabled = nextBtn.disabled = true; return; }
      const maxScroll = viewport.scrollWidth - viewport.clientWidth - 1;
      prevBtn.disabled = viewport.scrollLeft <= 0;
      nextBtn.disabled = viewport.scrollLeft >= maxScroll;
    }

    function scrollByAmount(dir) {
      const card = $('.card-item', viewport);
      const step = card ? card.getBoundingClientRect().width + 12 : viewport.clientWidth * 0.9;
      viewport.scrollBy({ left: dir * step, behavior: 'smooth' });
    }

    prevBtn.addEventListener('click', () => scrollByAmount(-1));
    nextBtn.addEventListener('click', () => scrollByAmount(1));
    viewport.addEventListener('scroll', debounce(updateButtons, 50));
    window.addEventListener('resize', debounce(updateButtons, 100));
    updateButtons();

    // keyboard: left/right when viewport focused
    viewport.addEventListener('keydown', (e) => {
      if (!isMobile()) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); scrollByAmount(1); }
      if (e.key === 'ArrowLeft')  { e.preventDefault(); scrollByAmount(-1); }
    });
  });
}


(function () {
  const $  = (sel, ctx=document) => ctx.querySelector(sel);
  const $$ = (sel, ctx=document) => Array.from(ctx.querySelectorAll(sel));
  function debounce(fn, ms){ let t; return (...a)=>{clearTimeout(t); t=setTimeout(()=>fn(...a),ms)}; }


  // ---------- TikTok profile embed hydration ----------
  let embedScriptInjected = false;
  function ensureTikTokScript() {
    if (embedScriptInjected) return;
    const s = document.createElement("script");
    s.src = "https://www.tiktok.com/embed.js";
    s.async = true;
    document.head.appendChild(s);
    embedScriptInjected = true;
  }

  async function hydrateEmbeds() {
    const nodes = $$(".tt-embed[data-handle]");
    if (!nodes.length) return;

    await Promise.all(nodes.map(async (el) => {
      const handle = (el.getAttribute("data-handle") || "").trim();
      if (!handle) return;
      try {
        const res = await fetch(`/assets/oembed/creators/${handle}.json`, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json && json.html) {
          el.innerHTML = json.html;
          ensureTikTokScript();
        } else {
          el.innerHTML = `<a href="https://www.tiktok.com/@${handle}">@${handle}</a>`;
        }
      } catch (e) {
        el.innerHTML = `<a href="https://www.tiktok.com/@${handle}">@${handle}</a>`;
      }
    }));
  }

  // ---------- Filtering ----------
  function normalize(s) {
    return (s || "").toString().toLowerCase();
  }

  function applyFilters() {
    const q = normalize($("#creator-search")?.value);
    const activeTags = $$(".chip.is-active").map(b => b.getAttribute("data-tag"));

    const cards = $$(".creator-card-wrapper");
    cards.forEach(card => {
      const name = normalize(card.getAttribute("data-name"));
      const handle = normalize(card.getAttribute("data-handle"));
      const tags = normalize(card.getAttribute("data-tags")); // space-delimited

      // text match
      const textOk = !q || name.includes(q) || handle.includes(q) || tags.includes(q);

      // tag match (all selected tags must exist)
      const tagOk = !activeTags.length || activeTags.every(t => tags.split(/\s+/).includes(t));

      card.style.display = (textOk && tagOk) ? "" : "none";
    });

    // hide empty category rows
    $$("#creator-directory .category-block").forEach(block => {
      const visible = $$(":scope .creator-card-wrapper", block).some(el => el.style.display !== "none");
      block.style.display = visible || block.id === "cat-other" ? "" : "none";
    });
  }

  // --- debounce ---
  function debounce(fn, ms) {
    let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  // --- select nav ---
  function setupCategoryJump() {
    const sel = document.getElementById("cat-jump");
    if (!sel) return;
    sel.addEventListener("change", () => {
      const id = sel.value;
      if (!id) return;
      const el = document.querySelector(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        // optional focus helper for a11y
        const h2 = el.querySelector("h2");
        if (h2) h2.tabIndex = -1, h2.focus();
      }
    });
  }

  // --- mobile accordions (progressive) ---
  function setupMobileAccordions() {
    const mq = window.matchMedia("(max-width: 640px)");
    const apply = () => {
      const blocks = document.querySelectorAll("#creator-directory .category-block");
      blocks.forEach(block => {
        const h2 = block.querySelector("h2");
        const content = block.querySelector(".grid-row, p.text-muted");
        if (!h2 || !content) return;

        // already wrapped?
        if (block.querySelector("details")) return;

        if (mq.matches) {
          const details = document.createElement("details");
          const summary = document.createElement("summary");
          summary.textContent = h2.textContent.trim();
          details.appendChild(summary);
          // move content inside details
          if (content) details.appendChild(content);
          // replace h2 with details
          h2.replaceWith(details);
        }
      });
    };
    apply();
    // Re-apply if viewport changes
    window.addEventListener("resize", debounce(apply, 150));
  }

  function setupFilters() {
    const search = document.getElementById("creator-search");
    if (search) search.addEventListener("input", debounce(applyFilters, 150), { passive: true });
    $$(".chip[data-tag]").forEach(btn => {
      btn.addEventListener("click", () => {
        btn.classList.toggle("is-active");
        applyFilters();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupFilters();
    setupCategoryJump();
    setupMobileAccordions();
    applyFilters();
    hydrateEmbeds().then(applyFilters);
    setupCarousels();
  });
})();
