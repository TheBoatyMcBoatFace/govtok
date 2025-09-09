// assets/js/share-gallery-init.js
import { initShareGallery } from "/assets/js/share-gallery.js";

// Find any share galleries on the page and boot them.
document.querySelectorAll(".share-gallery").forEach((node) => {
  // Expect the id to be like "<prefix>Gallery"
  const id = node.id || "";
  const idPrefix = id.endsWith("Gallery") ? id.slice(0, -7) : "share";

  // Read manifest URL from data-source put there by the template.
  const source = (node.dataset.source || "").trim();
  if (!source) {
    console.warn(`[share-gallery-init] Missing data-source for #${id}. Skipping.`);
    return;
  }

  // Check required sibling elements exist for this prefix.
  const need = (s) => document.getElementById(`${idPrefix}${s}`);
  if (!(need("Modal") && need("Img") && need("Vid") && need("Download"))) {
    console.warn(`[share-gallery-init] Missing modal parts for prefix "${idPrefix}". Skipping.`);
    return;
  }

  initShareGallery({ idPrefix, source });
});
