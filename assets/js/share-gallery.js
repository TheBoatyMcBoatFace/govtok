/* assets/js/share-gallery.js

*/

function el(sel, root = document) { return root.querySelector(sel); }
function els(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

async function fetchJSON(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`share-gallery: failed to load ${url}`);
  return res.json();
}

async function loadItems({ source, dir }) {
  // 1) Explicit manifest wins
  if (source) {
    const data = await fetchJSON(source);
    return Array.isArray(data) ? data : [];
  }
  // 2) Directory: check conventional manifest names (no hardcoding file *lists*)
  if (dir) {
    for (const name of ["manifest.json", "_index.json"]) {
      try {
        const data = await fetchJSON(`${dir.replace(/\/+$/, "")}/${name}`);
        if (Array.isArray(data) && data.length) return data;
      } catch { /* try next */ }
    }
  }
  // 3) Nothing to do (NO guessing filenames)
  console.warn("[share-gallery] No media manifest found. Provide {source} or {dir} with a manifest.json.");
  return [];
}

function renderThumb(container, item) {
  const wrap = document.createElement("div");
  wrap.className = "share-item";
  wrap.tabIndex = 0;
  wrap.dataset.type = item.type;
  wrap.dataset.src = item.src;
  wrap.dataset.alt = item.alt || "";

  if (item.type === "video") {
    wrap.classList.add("is-video");
    const v = document.createElement("video");
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "metadata";
    if (item.poster) v.poster = item.poster;
    v.src = item.src;
    v.setAttribute("aria-label", item.alt || "Preview video");
    wrap.appendChild(v);
  } else {
    const img = document.createElement("img");
    img.src = item.src;
    img.alt = item.alt || "Share card";
    wrap.appendChild(img);
  }
  container.appendChild(wrap);
}

function wireAutoplay(container) {
  const io = new IntersectionObserver(
    entries => {
      entries.forEach(({ isIntersecting, target }) => {
        const vid = target.querySelector("video");
        if (!vid) return;
        if (isIntersecting) vid.play().catch(()=>{});
        else vid.pause();
      });
    },
    { root: container, threshold: 0.6 }
  );
  els(".share-item", container).forEach(card => {
    if (card.querySelector("video")) io.observe(card);
  });
}

function wireClicks({ gallery, modal, img, vid, dl }) {
  function open(src, type, alt) {
    if (type === "video") {
      img.style.display = "none";
      vid.style.display = "block";
      vid.src = src;
      vid.currentTime = 0;
      vid.play().catch(()=>{});
      vid.setAttribute("aria-label", alt || "Selected video");
    } else {
      vid.pause(); vid.src = "";
      img.style.display = "block";
      vid.style.display = "none";
      img.src = src;
      img.alt = alt || "Selected share card";
    }
    dl.href = src;
    dl.download = src.split("/").pop();
    modal.showModal();
  }

  gallery.addEventListener("click", e => {
    const card = e.target.closest(".share-item");
    if (!card) return;
    open(card.dataset.src, card.dataset.type, card.dataset.alt);
  });

  gallery.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      const card = e.target.closest(".share-item");
      if (!card) return;
      e.preventDefault();
      open(card.dataset.src, card.dataset.type, card.dataset.alt);
    }
  });

  el(".preview-close", modal)?.addEventListener("click", () => {
    vid.pause();
    modal.close();
  });

  modal.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      vid.pause();
      modal.close();
    }
  });
}

export async function initShareGallery(cfg) {
  const id = (cfg?.idPrefix || "share").trim();
  const gallery = el(`#${id}Gallery`);
  const modal   = el(`#${id}Modal`);
  const img     = el(`#${id}Img`);
  const vid     = el(`#${id}Vid`);
  const dl      = el(`#${id}Download`);

  if (!gallery || !modal || !img || !vid || !dl) {
    console.warn(`[share-gallery] Missing elements for idPrefix="${id}". Skipping.`);
    return;
  }

  let items = [];
  try {
    items = await loadItems({ source: cfg?.source || window.SHARE_MEDIA_SOURCE, dir: cfg?.dir || window.SHARE_MEDIA_DIR });
  } catch (e) {
    console.error(e);
  }
  if (!items.length) return; // NO hardcoded fallbacks

  items.forEach(item => {
    const normalized = {
      type: (item.type === "video") ? "video" : "image",
      src:  String(item.src || "").trim(),
      poster: item.poster ? String(item.poster).trim() : "",
      alt: String(item.alt || "").trim()
    };
    if (!normalized.src) return;
    renderThumb(gallery, normalized);
  });

  wireAutoplay(gallery);
  wireClicks({ gallery, modal, img, vid, dl });
}
