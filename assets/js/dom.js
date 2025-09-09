// assets/js/dom.js

export const els = {
  form:        document.getElementById("generator-form"),
  role:        document.getElementById("role"),
  tone:        document.getElementById("tone"),
  issue:       document.getElementById("issue"),
  location:    document.getElementById("location"),
  userLine:    document.getElementById("user_line"),
  userHint:    document.getElementById("user_line_hint"),
  output:      document.getElementById("output"),
  commentText: document.getElementById("commentText"),
  copyBtn:     document.getElementById("copy"),
};

function titleCase(s = "") {
  return s.replace(/[-_]/g, " ").replace(/\b\w/g, m => m.toUpperCase());
}

// Roles (emoji + label)
export function populateRoleSelect(rolesIndex = []) {
  els.role.innerHTML =
    `<option value="">Select a role…</option>` +
    rolesIndex
      .map(r => {
        const label = r.label || titleCase(r.id);
        const emoji = r.emoji ? `${r.emoji} ` : "";
        return `<option value="${r.id}" aria-label="${label}">${emoji}${label}</option>`;
      })
      .join("");
}

// Tone order
// — Populate the Tone dropdown (union across all banks, ordered by config)
export function populateToneSelect(roleData = {}, toneOrder = []) {
  const banks = roleData?.banks || {};
  const tonesSet = new Set();

  ["openers","bridges","lines","asks"].forEach(cat => {
    const obj = banks[cat];
    if (obj && typeof obj === "object") {
      Object.keys(obj).forEach(k => tonesSet.add(k));
    }
  });

  // Back-compat: old roles that still have `tones`
  if (tonesSet.size === 0 && roleData?.tones && typeof roleData.tones === "object") {
    Object.keys(roleData.tones).forEach(k => tonesSet.add(k));
  }

  // Order: prefer config.defaults.tone_order; else sensible fallback
  const ORDER = Array.isArray(toneOrder) && toneOrder.length
    ? toneOrder
    : ["serious","boomer","millennial","genz","trumper","legalese","simple"];

  const keys = Array.from(tonesSet).sort((a,b) => ORDER.indexOf(a) - ORDER.indexOf(b));

  els.tone.innerHTML =
    `<option value="">Select a tone…</option>` +
    keys.map(t => `<option value="${t}">${t.replace(/\b\w/g,m=>m.toUpperCase())}</option>`).join("");
}

// Issues (flat)
export function populateIssueSelect(issuesMap = {}) {
  const list = Object.values(issuesMap).map(x => ({
    id: x.id,
    label: x.label || titleCase(x.id),
    emoji: x.emoji || ""
  }));

  // Sort alphabetically by label
  list.sort((a, b) => a.label.localeCompare(b.label));

  els.issue.innerHTML =
    `<option value="">Select a top concern…</option>` +
    list.map(it => {
      const emoji = it.emoji ? `${it.emoji} ` : "";
      return `<option value="${it.id}">${emoji}${it.label}</option>`;
    }).join("");
}

// Regions & States
export function populateLocationSelect(registry = { regions:{}, states:{} }) {
  if (!els.location) return;
  const regs = registry.regions || {};
  const sts  = registry.states  || {};

  const regionOptions = Object.entries(regs)
    .sort((a,b)=> (a[1].label || a[0]).localeCompare(b[1].label || b[0]))
    .map(([code, info]) => `<option value="region:${code}">${info.label}</option>`)
    .join("");

  const stateOptions = Object.entries(sts)
    .sort((a,b)=> a[0].localeCompare(b[0]))
    .map(([abbr, info]) => `<option value="state:${abbr}">${info.name}</option>`)
    .join("");

  els.location.innerHTML = [
    `<option value="">No location</option>`,
    `<optgroup label="Regions">${regionOptions}</optgroup>`,
    `<optgroup label="States">${stateOptions}</optgroup>`
  ].join("\n");
}
