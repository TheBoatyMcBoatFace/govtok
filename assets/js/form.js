// assets/js/form.js
// -----------------------------------------------------------------------------
// Prefills a *tone-based* personal sentence stem from chunks.personal.yml,
// token-replaces it (including {region_def} with article), and if the user
// leaves it unchanged, autocompletes with chunks.personal.default.
// Also logs the generated output to Cloudflare D1 exactly once per generation.
// -----------------------------------------------------------------------------

import { loadSeeds, loadRole } from "./seeds.js";
import { assemble, replaceTokens } from "./compose.js";
import {
  els,
  populateRoleSelect,
  populateIssueSelect,
  populateToneSelect,
  populateLocationSelect
} from "./dom.js";

/* ------------------------------ small helpers ------------------------------ */

function tc(s = "") {
  return s.replace(/[-_]/g, " ").replace(/\b\w/g, m => m.toUpperCase());
}

function buildCtx({ role, roleLabel, location, config, issues, issueId }) {
  const issueLabel = issues?.[issueId]?.label || tc(issueId || "");
  return {
    role,
    role_label: roleLabel || tc(role || ""),
    region: location?.region || "",
    state: location?.state || "",
    issue_label: issueLabel,
    rule_name: (config?.rule_name || "Roadless Rule")
  };
}

// Decide if a stem requires a state/region and whether we have those.
function stemAllowedForLocation(stem = "", loc = { region: "", state: "" }) {
  const needsState = stem.includes("{state}");
  const needsRegion = stem.includes("{region}") || stem.includes("{region_def}");
  if (needsState && !loc.state) return false;
  if (needsRegion && !loc.region) return false;
  return true;
}

// Pick a stem based on tone → fallback to global
function pick(arr) {
  return Array.isArray(arr) && arr.length
    ? arr[Math.floor(Math.random() * arr.length)]
    : "";
}

function pickPersonalStem(banks, tone, location, ctx) {
  const personal = banks?.chunks?.personal || {};
  const byTone = personal?.by_tone?.[tone] || [];
  const base = Array.isArray(byTone) && byTone.length ? byTone : (personal?.stems || []);

  // Filter by availability of {state}/{region_def}
  const candidates = base.filter(st => stemAllowedForLocation(String(st), location));
  const stemTemplate = pick(candidates.length ? candidates : base);
  if (!stemTemplate) return "";

  return replaceTokens(stemTemplate, ctx);
}

/* --------------------------------- main ------------------------------------ */

export async function initGenerator() {
  const banks = await loadSeeds();
  populateRoleSelect(banks.rolesIndex);
  populateIssueSelect(banks.issues);
  populateLocationSelect(banks.regions);

  let currentRole = null;
  let currentRoleLabel = "";
  let currentStem = ""; // the exact prefilled stem (with tokens resolved & trailing space)

  function computeRegionDef(rawRegionLabel = "") {
    if (!rawRegionLabel) return "";
    const match = Object.entries(banks.regions?.regions || {})
      .find(([, v]) => v.label === rawRegionLabel);
    if (!match) return rawRegionLabel;
    const [, meta] = match;
    return (meta.article ? `${meta.article} ${meta.label}` : meta.label);
  }

  function readLocation() {
    const val = els.location?.value || "";
    const out = { region: "", state: "" };
    if (val.startsWith("region:")) {
      const code = val.split(":", 2)[1];
      const meta = banks.regions.regions?.[code];
      if (meta) out.region = meta.label;
    } else if (val.startsWith("state:")) {
      const ab = val.split(":", 2)[1];
      const st = banks.regions.states?.[ab];
      if (st) {
        out.state = st.name;
        const regMeta = banks.regions.regions?.[st.region];
        if (regMeta) out.region = regMeta.label;
      }
    }
    return out;
  }

  function setPersonalUI() {
    const role = els.role.value;
    const tone = els.tone.value || "serious";
    const issueId = els.issue.value;
    const location = readLocation();

    const region_def = computeRegionDef(location.region);
    const ctx = buildCtx({
      role,
      roleLabel: currentRoleLabel,
      location,
      config: banks.config,
      issues: banks.issues,
      issueId
    });
    ctx.region_def = region_def;

    // Hint text
    const hint = banks?.chunks?.personal?.hint || "Finish this sentence (or leave it and we’ll complete it).";
    if (els.userHint) els.userHint.textContent = replaceTokens(hint, ctx);

    // Only (re)seed the textarea if it’s empty or still contains the prior stem prefix.
    const userVal = (els.userLine.value || "");
    const stillStem = currentStem && (userVal === currentStem || userVal === `${currentStem} `);

    if (!userVal || stillStem) {
      const stem = pickPersonalStem(banks, tone, location, ctx);
      currentStem = stem ? `${stem} ` : ""; // trailing space for nicer typing
      els.userLine.value = currentStem;
      els.userLine.dataset.stem = currentStem; // keep exact string for later comparison
    } else {
      // keep user’s custom text; update data-stem to new potential stem for detection
      const stem = pickPersonalStem(banks, tone, location, ctx);
      currentStem = stem ? `${stem} ` : "";
      els.userLine.dataset.stem = currentStem;
    }

    // Placeholder also shows the chosen stem if the box is cleared
    if (!els.userLine.value) {
      const stem = pickPersonalStem(banks, tone, location, ctx);
      els.userLine.placeholder = stem ? `${stem} …` : "In my own experience…";
    } else {
      els.userLine.placeholder = "";
    }
  }

  // --- hydrate from URL if present (pre-fill the form on load)
  {
    const q = new URLSearchParams(location.search);
    const qp = (k) => q.get(k) || "";

    if (q.has("role")) {
      els.role.value = qp("role");
      if (els.role.value) {
        currentRole = await loadRole(els.role.value);
        const toneOrder = banks?.config?.defaults?.tone_order || [];
        populateToneSelect(currentRole, toneOrder);
        const meta = banks.rolesIndex.find(r => r.id === els.role.value);
        currentRoleLabel = meta?.label || tc(els.role.value);
      }
    }

    if (q.has("tone"))  els.tone.value  = qp("tone");
    if (q.has("issue")) els.issue.value = qp("issue");

    // Clean geography params (?state=UT or ?region=pacific-northwest)
    if (q.has("state")) {
      els.location.value = `state:${qp("state")}`;
    } else if (q.has("region")) {
      els.location.value = `region:${qp("region")}`;
    } else if (q.has("location")) {
      els.location.value = qp("location");
    }

    if (q.has("user")) els.userLine.value = qp("user");

    setPersonalUI();
  }

  // React to selection changes
  els.role.addEventListener("change", async () => {
    const rid = els.role.value;
    els.tone.innerHTML = `<option value="">Loading tones…</option>`;
    currentRole = rid ? await loadRole(rid) : null;

    const meta = banks.rolesIndex.find(r => r.id === rid);
    currentRoleLabel = meta?.label || tc(rid || "");

    const toneOrder = banks?.config?.defaults?.tone_order || [];
    if (currentRole) populateToneSelect(currentRole, toneOrder);

    setPersonalUI();
  });

  els.tone.addEventListener("change", setPersonalUI);
  els.issue.addEventListener("change", setPersonalUI);
  els.location.addEventListener("change", setPersonalUI);

  els.form.addEventListener("submit", e => {
    e.preventDefault();

    const role     = els.role.value;
    const tone     = els.tone.value || "serious";
    const issueId  = els.issue.value;
    const location = readLocation();
    const region_def = computeRegionDef(location.region);

    if (!role || !tone || !issueId) return;

    // Build ctx for token replacement in fallback default if needed
    const roleMeta  = banks.rolesIndex.find(r => r.id === role);
    const roleLabel = roleMeta?.label || tc(role);
    const ctx = buildCtx({ role, roleLabel, location, config: banks.config, issues: banks.issues, issueId });
    ctx.region_def = region_def;

    // Personal completion: if the user left the field blank OR unchanged stem,
    // we auto-complete with personal.default.
    const userRaw     = (els.userLine.value || "").trim();
    const stemPrefix  = (els.userLine.dataset.stem || "").trim();
    const personalCfg = banks?.chunks?.personal || {};
    const fallback    = replaceTokens(personalCfg.default || "forests help me and my community.", ctx);

    let userLineFinal = userRaw;
    if (!userRaw || userRaw === stemPrefix || userRaw === stemPrefix.replace(/\s+$/, "")) {
      // treat it as stem only; append default
      const useStem = stemPrefix || pickPersonalStem(banks, tone, location, ctx);
      userLineFinal = `${(useStem || "").replace(/\s+$/, "")} ${fallback}`.trim();
    }

    // persist selections to the URL (no reload), with clean geography
    const params = new URLSearchParams({
      role,
      tone,
      issue: issueId,
      user: userLineFinal
    });

    if (els.location.value.startsWith("state:")) {
      params.set("state", els.location.value.split(":", 2)[1]);
    } else if (els.location.value.startsWith("region:")) {
      params.set("region", els.location.value.split(":", 2)[1]);
    }
    // drop empties
    for (const [k, v] of [...params]) if (!v) params.delete(k);

    const newUrl = `${window.location.pathname}?${params.toString()}`;
    history.replaceState(null, "", newUrl);

    let text = "";
    try {
      text = assemble(
        {
          role,
          roleLabel,
          tone,
          issueId,
          location: { ...location, region: location.region },
          user_line: userLineFinal
        },
        banks,
        currentRole
      );
    } catch (err) {
      console.error("assemble() failed:", err);
      alert("Couldn’t generate the comment. Check the console for details.");
      return;
    }

    // Enforce 5k limit in UI as well (comment form limit)
    els.commentText.value = (text || "(No text produced)").slice(0, 5000);
    els.output.classList.remove("display-none");
  });

  // ---------------------------------------------------------------------------
  // Dialog + navigation
  // - Primary button opens official form in a new tab
  // - This tab navigates to /share with the same query params
  // - Share button also sends this tab to /share with params
  // ---------------------------------------------------------------------------
  const dlg = document.getElementById("copyDialog");
  const dlgSubmitBtn = document.getElementById("copyDialogSubmit");
  const dlgShareBtn  = document.getElementById("copyDialogShare"); // optional, if present

  function forwardParamsToShare() {
    const cur = new URLSearchParams(window.location.search);
    const pass = new URLSearchParams();
    ["role", "tone", "issue", "state", "region", "user"].forEach(k => {
      const v = cur.get(k);
      if (v) pass.set(k, v);
    });
    // Also forward UTM saved in sessionStorage (if any)
    try {
      const utm = JSON.parse(sessionStorage.getItem("utm") || "{}");
      Object.entries(utm).forEach(([k, v]) => v && pass.set(k, v));
    } catch {}
    window.location.href = pass.toString() ? `/share?${pass.toString()}` : "/share";
  }

  /* ---------------------- D1 logging (once per gen) ----------------------- */
  let _loggedThisOutput = false;
  function logGenerationOnce(extra = {}) {
    if (_loggedThisOutput) return;
    _loggedThisOutput = true;

    let utm = {};
    try { utm = JSON.parse(sessionStorage.getItem("utm") || "{}"); } catch {}

    const payload = {
      role: els.role.value,
      tone: els.tone.value || "serious",
      issue: els.issue.value,
      location: readLocation(),                          // { region, state }
      user_line: (els.userLine.value || "").trim(),
      text: els.commentText.value || "",                 // full output text
      generator_url: window.location.href,
      referrer: document.referrer || "",
      utm,
      ...extra
    };

    // Cap at 5,000 characters (matches official form limit)
    if (payload.text && payload.text.length > 5000) {
      payload.text = payload.text.slice(0, 5000);
    }

    // fire-and-forget; never block UX
    fetch("/api/submission", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    }).catch(() => {});
  }
  /* ------------------------------------------------------------------------ */

  if (dlgSubmitBtn) {
    dlgSubmitBtn.addEventListener("click", e => {
      e.preventDefault();

      // ensure we have recorded at least once before leaving
      logGenerationOnce({ trigger: "open_official_form" });

      const url =
        window.COMMENT_URL || "https://www.regulations.gov/commenton/FS-2025-0001-0001";
      try { track?.("open_official_form_from_dialog"); } catch {}
      window.open(url, "_blank", "noopener");  // gov page in a new tab
      dlg?.close?.();
      forwardParamsToShare();                   // this tab -> /share with params
    });
  }

  if (dlgShareBtn) {
    dlgShareBtn.addEventListener("click", e => {
      e.preventDefault();
      logGenerationOnce({ trigger: "share_page" });
      dlg?.close?.();
      forwardParamsToShare();                   // this tab -> /share with params
    });
  }

  // Copy button -> open dialog
  els.copyBtn?.addEventListener("click", async () => {
    const txt = els.commentText.value || "";
    if (!txt) return;

    try {
      // Copy at most 5,000 chars (official form limit)
      const toCopy = txt.length > 5000 ? txt.slice(0, 5000) : txt;
      await navigator.clipboard.writeText(toCopy);
      if (txt.length > 5000) {
        console.warn("Output > 5000 chars; copied first 5000.");
      }
    } catch {
      alert("Copy failed — select the text and copy manually.");
      return;
    }

    // record once when the user has copied successfully
    logGenerationOnce({ trigger: "copy" });

    if (typeof dlg?.showModal === "function") dlg.showModal();
    else alert("Copied. Now paste on the official form.");
  });
}
