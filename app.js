"use strict";

const STORAGE_KEYS = {
  theme: "ai-almanac-theme",
  saved: "ai-almanac-saved",
  layout: "ai-almanac-layout",
};

const VALID_VIEWS = ["archive", "news", "vault", "matrix", "benchmarks"];

const state = {
  data: null,
  view: "archive",
  category: "all",
  vaultType: "all",
  newsTrack: "all",
  matrixTab: "domestic-api",
  matrixScenario: "all",
  layout: "gallery",
  scope: "all",
  impact: "all",
  tag: null,
  sort: "priority",
  saved: new Set(),
  readerEntryId: null,
  readerList: [],
  paletteIndex: 0,
  searchCategory: "all",
  searchIndex: [],
  paletteItems: [],
  reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};

let tickerTween = null;
let toastTimer = null;

const els = {
  topbar: document.querySelector("#site-topbar"),
  brandHome: document.querySelector("#brand-home"),
  viewSwitcher: document.querySelector("#view-switcher"),
  mobileViewSwitcher: document.querySelector("#mobile-view-switcher"),
  readingProgressBar: document.querySelector("#reading-progress-bar"),
  tickerTrack: document.querySelector("#ticker-track"),
  appShell: document.querySelector("#app-shell"),
  sidebarTitle: document.querySelector("#sidebar-title"),
  sidebarUpdated: document.querySelector("#sidebar-updated"),
  sidebarFacets: document.querySelector("#sidebar-facets"),
  workspaceBar: document.querySelector("#workspace-bar"),
  mobileCatWrap: document.querySelector("#mobile-cat-wrap"),
  mobileCatBtn: document.querySelector("#mobile-cat-btn"),
  mobileCatLabel: document.querySelector("#mobile-cat-label"),
  mobileCatMenu: document.querySelector("#mobile-cat-menu"),
  freshnessPill: document.querySelector("#freshness-pill"),
  freshnessText: document.querySelector("#freshness-text"),
  archiveControls: document.querySelector("#archive-controls"),
  layoutSwitcher: document.querySelector("#layout-switcher"),
  filterToggleBtn: document.querySelector("#filter-toggle-btn"),
  filterActiveBadge: document.querySelector("#filter-active-badge"),
  filterPopover: document.querySelector("#filter-popover"),
  scopeSegmented: document.querySelector("#scope-segmented"),
  impactSegmented: document.querySelector("#impact-segmented"),
  popoverResetBtn: document.querySelector("#popover-reset-btn"),
  tagPills: document.querySelector("#tag-pills"),
  sortBtn: document.querySelector("#sort-btn"),
  sortLabel: document.querySelector("#sort-label"),
  sortMenu: document.querySelector("#sort-menu"),
  activeFilterStrip: document.querySelector("#active-filter-strip"),
  viewStage: document.querySelector("#view-stage"),
  cmdTriggerBtn: document.querySelector("#cmd-trigger-btn"),
  navSavedBtn: document.querySelector("#nav-saved-btn"),
  savedCountBadge: document.querySelector("#saved-count-badge"),
  themeToggleBtn: document.querySelector("#theme-toggle-btn"),
  cmdPalette: document.querySelector("#cmd-palette"),
  paletteBox: document.querySelector("#palette-box"),
  cmdInput: document.querySelector("#cmd-input"),
  cmdClearBtn: document.querySelector("#cmd-clear-btn"),
  cmdCloseBtn: document.querySelector("#cmd-close-btn"),
  cmdResults: document.querySelector("#cmd-results"),
  detailReader: document.querySelector("#detail-reader"),
  readerModal: document.querySelector("#reader-modal"),
  readerScroll: document.querySelector("#reader-scroll"),
  readerSource: document.querySelector("#reader-source"),
  readerBadge: document.querySelector("#reader-badge"),
  readerImpact: document.querySelector("#reader-impact"),
  readerBookmarkBtn: document.querySelector("#reader-bookmark-btn"),
  readerCloseBtn: document.querySelector("#reader-close-btn"),
  readerTitle: document.querySelector("#reader-title"),
  readerSummary: document.querySelector("#reader-summary"),
  readerCaveat: document.querySelector("#reader-caveat"),
  readerCaveatText: document.querySelector("#reader-caveat-text"),
  readerDetails: document.querySelector("#reader-details"),
  readerCopyBox: document.querySelector("#reader-copy-box"),
  readerCopyLabel: document.querySelector("#reader-copy-label"),
  readerCopyBtn: document.querySelector("#reader-copy-btn"),
  readerCopyValue: document.querySelector("#reader-copy-value"),
  readerLinksSection: document.querySelector("#reader-links-section"),
  readerLinks: document.querySelector("#reader-links"),
  readerTags: document.querySelector("#reader-tags"),
  readerPrevBtn: document.querySelector("#reader-prev-btn"),
  readerNextBtn: document.querySelector("#reader-next-btn"),
  readerDate: document.querySelector("#reader-date"),
  readerShareBtn: document.querySelector("#reader-share-btn"),
  toast: document.querySelector("#toast"),
};

function hasGSAP() {
  return typeof window.gsap !== "undefined";
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 2200);
}

async function copyText(text, successMsg = "已复制到剪贴板") {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return true;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
  const active = document.activeElement;
  (document.querySelector("[aria-modal=true]:not(.hidden)") || document.body).appendChild(ta);
  ta.select();
  try {
    if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
    showToast(successMsg);
    return true;
  } catch {
    showToast("复制失败，请手动复制");
    return false;
  } finally {
    ta.remove();
    active?.focus({preventScroll:true});
  }
}

/* Persistence */
function initPreferences() {
  try {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    const theme = savedTheme === "obsidian" || savedTheme === "paper" ? savedTheme : "paper";
    applyTheme(theme, false);

    const savedLayout = localStorage.getItem(STORAGE_KEYS.layout);
    if (["gallery", "almanac", "chronicle"].includes(savedLayout)) {
      state.layout = savedLayout;
    }

    const savedRaw = localStorage.getItem(STORAGE_KEYS.saved);
    if (savedRaw) {
      JSON.parse(savedRaw).forEach((id) => state.saved.add(id));
    }
  } catch {
    // Storage restricted
  }
  updateSavedBadge();
}

function applyTheme(theme, persist = true) {
  document.documentElement.setAttribute("data-theme", theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", theme === "obsidian" ? "#0b0f12" : "#f5f6f3");
  if (persist) {
    try { localStorage.setItem(STORAGE_KEYS.theme, theme); } catch {}
  }
}

function persistSaved() {
  try {
    localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify([...state.saved]));
  } catch {}
  updateSavedBadge();
}

function updateSavedBadge() {
  const count = state.saved.size;
  els.savedCountBadge.textContent = String(count);
  els.savedCountBadge.classList.toggle("hidden", count === 0);
  els.navSavedBtn.classList.toggle("active", state.view === "archive" && state.scope === "saved");
}

function toggleSave(id) {
  if (state.saved.has(id)) {
    state.saved.delete(id);
    showToast("已取消收藏");
  } else {
    state.saved.add(id);
    showToast("已加入我的收藏");
  }
  persistSaved();
  if (state.readerEntryId === id) {
    els.readerBookmarkBtn.classList.toggle("is-saved", state.saved.has(id));
  }
  if (state.view === "archive" && state.scope === "saved") {
    renderArchiveView();
  } else {
    reflectBookmarks();
  }
}

/* Mobile View Switcher Sync */
function buildMobileNav() {
  const buttons = [...els.viewSwitcher.querySelectorAll(".view-tab")];
  els.mobileViewSwitcher.innerHTML = buttons
    .map((btn) => {
      const view = btn.dataset.view;
      const label = btn.querySelector("span").textContent;
      const svg = btn.querySelector("svg").outerHTML;
      return `<button type="button" class="view-tab ${view === state.view ? "active" : ""}" data-view="${view}" aria-current="false">${svg}<span>${escapeHtml(label)}</span></button>`;
    })
    .join("");
}

function syncViewTabs() {
  document.querySelectorAll(".view-tab[data-view]").forEach((btn) => {
    const isActive = btn.dataset.view === state.view;
    btn.classList.toggle("active", isActive);
    if (btn.getAttribute("role") === "tab") {
      btn.setAttribute("aria-selected", String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    } else {
      btn.setAttribute("aria-current", isActive ? "page" : "false");
    }
  });
  const activeTab = els.mobileViewSwitcher.querySelector(".active");
  if (activeTab?.getClientRects().length) {
    activeTab.scrollIntoView({ inline: "center", block: "nearest", behavior: state.reduceMotion ? "auto" : "smooth" });
  }
}

function dateLine(item) {
  return `事件 <time datetime="${escapeHtml(item.eventDate)}">${escapeHtml(item.eventDate)}</time> · 核验 <time datetime="${escapeHtml(item.verifiedAt)}">${escapeHtml(item.verifiedAt)}</time>`;
}

function sourcePill(item) {
  return `<span class="source-type">${escapeHtml(item.sourceType)}</span>`;
}

function isRecent(item) {
  const days = (Date.parse(state.data.meta.updatedDate) - Date.parse(item.eventDate)) / 86400000;
  return days >= 0 && days <= 2;
}

function externalLink(url, label, style = "btn btn-ghost") {
  return url ? `<a class="${style}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-stop-card>${escapeHtml(label)} <span aria-hidden="true">↗</span></a>` : "";
}

function reflectBookmarks() {
  document.querySelectorAll("[data-save-id], #reader-bookmark-btn").forEach((btn) => {
    const saved = state.saved.has(btn.dataset.saveId || state.readerEntryId);
    btn.classList.toggle("is-saved", saved);
    btn.setAttribute("aria-label", saved ? "取消收藏" : "收藏");
    btn.setAttribute("aria-pressed", String(saved));
  });
}

function updateProgress() {
  const distance = document.documentElement.scrollHeight - window.innerHeight;
  els.readingProgressBar.style.width = `${distance > 0 ? Math.min(window.scrollY / distance, 1) * 100 : 0}%`;
}

let tickerPaused = false;

function setupTicker() {
  const ticker = document.querySelector("#ticker-bar");
  const button = document.querySelector("#ticker-pause");
  const text = document.querySelector("#ticker-pause-text");
  const icon = document.querySelector("#ticker-pause-icon");
  const viewport = els.tickerTrack.parentElement;
  const group = (clone) => `<div class="ticker-group"${clone ? ' aria-hidden="true" inert' : ""}>
    ${state.data.spotlight.ticker.map((item) => `<button type="button" class="ticker-item" data-open-entry="${escapeHtml(item.entryId)}"${clone ? ' tabindex="-1" aria-hidden="true"' : ""}>
      <span class="ticker-tag">${escapeHtml(item.tag)}</span><span>${escapeHtml(item.text)}</span>
    </button>`).join("")}
  </div>`;
  els.tickerTrack.innerHTML = group(false) + group(true);
  ticker.classList.remove("hidden");

  const sync = () => {
    ticker.classList.toggle("ticker-reduced", state.reduceMotion || !hasGSAP());
    button.hidden = state.reduceMotion || !hasGSAP();
    button.setAttribute("aria-pressed", String(tickerPaused));
    text.textContent = tickerPaused ? "继续滚动" : "暂停滚动";
    icon.setAttribute("d", tickerPaused ? "m7 5 8 5-8 5Z" : "M7 5v10m6-10v10");
    tickerTween?.paused(state.reduceMotion || tickerPaused || viewport.matches(":hover, :focus-within"));
  };
  if (hasGSAP()) {
    tickerTween = window.gsap.to(els.tickerTrack, { xPercent: -50, duration: 38, ease: "none", repeat: -1, paused: true });
  }
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  motion.addEventListener("change", () => {
    state.reduceMotion = motion.matches;
    if (state.reduceMotion) tickerTween?.progress(0);
    sync();
  });
  ["mouseenter", "mouseleave", "focusin", "focusout"].forEach((name) => {
    viewport.addEventListener(name, () => requestAnimationFrame(sync));
  });
  button.addEventListener("click", () => {
    tickerPaused = !tickerPaused;
    sync();
  });
  sync();
}

function updateHero() {
  const { entries, newsStream, vault, matrix, benchmarks, spotlight, meta } = state.data;
  const counts = { entries, newsStream, vault, domesticApis: matrix.domesticApis, boards: benchmarks.boards };
  document.querySelectorAll("[data-stat]").forEach((stat) => {
    stat.textContent = counts[stat.dataset.stat].length;
  });
  const edition = document.querySelector(".hero-edition time");
  edition.dateTime = meta.updatedDate;
  edition.textContent = meta.updatedDate.replaceAll("-", ".");
  els.sidebarUpdated.textContent = meta.updatedDate.slice(5);
  els.freshnessText.textContent = `近 3 日动态 · ${entries.filter(isRecent).length}`;
  document.querySelector("#weekly-list").innerHTML = spotlight.week.map((item) => {
    const entry = entries.find((e) => e.id === item.entryId);
    return `<li><button type="button" data-open-entry="${escapeHtml(entry.id)}">
      <span class="weekly-meta"><time datetime="${escapeHtml(entry.eventDate)}">${escapeHtml(entry.eventDate)}</time>${sourcePill(entry)}</span>
      <strong>${escapeHtml(item.text)}</strong>
    </button></li>`;
  }).join("");
  document.querySelector("#static-api").hidden = true;
}

function getCategoryIcon(name) {
  const icons = {
    grid: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/></svg>',
    spark: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M10 2.5L12.1 7.9L17.5 10L12.1 12.1L10 17.5L7.9 12.1L2.5 10L7.9 7.9L10 2.5Z" stroke-linejoin="round"/></svg>',
    radio: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><circle cx="10" cy="10" r="2.2"/><path d="M6.4 13.6a5.1 5.1 0 0 1 0-7.2M13.6 6.4a5.1 5.1 0 0 1 0 7.2" stroke-linecap="round"/></svg>',
    code: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M7 6L3 10L7 14M13 6L17 10L13 14M11 4.5L9 15.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    book: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M4.5 4.2C4.5 3.5 5.1 3 5.8 3H15.5V16.8H5.8C5.1 16.8 4.5 16.2 4.5 15.5V4.2Z"/><path d="M4.5 14H15.5"/></svg>',
    gift: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><rect x="3.2" y="7.5" width="13.6" height="9.3" rx="1.4"/><path d="M2.5 7.5H17.5M10 7.5V16.8M10 7.5C8.5 7.5 6.8 6.4 6.8 5.1C6.8 4.1 7.6 3.4 8.5 3.4C9.5 3.4 10 4.8 10 7.5ZM10 7.5C11.5 7.5 13.2 6.4 13.2 5.1C13.2 4.1 12.4 3.4 11.5 3.4C10.5 3.4 10 4.8 10 7.5Z"/></svg>',
    shield: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M10 2.6L16.2 5.2V9.8C16.2 13.6 13.5 16.4 10 17.6C6.5 16.4 3.8 13.6 3.8 9.8V5.2L10 2.6Z" stroke-linejoin="round"/></svg>',
  };
  return icons[name] || icons.grid;
}

function renderSidebar() {
  const { entries, categories, newsStream, vault } = state.data;
  let facets = [];
  let activeVal = "all";
  if (state.view === "archive") {
    els.sidebarTitle.textContent = "档案分类";
    activeVal = state.category;
    facets = categories.map((c) => ({
      id: c.id,
      label: c.label,
      icon: getCategoryIcon(c.icon),
      count: c.id === "all" ? entries.length : entries.filter((e) => e.category === c.id).length,
    }));
  } else if (state.view === "news") {
    els.sidebarTitle.textContent = "时事赛道";
    activeVal = state.newsTrack;
    const tracks = ["all", ...new Set(newsStream.map((n) => n.track))];
    facets = tracks.map((t) => ({
      id: t,
      label: t === "all" ? "全部时事" : t,
      icon: getCategoryIcon(t === "all" ? "radio" : "spark"),
      count: t === "all" ? newsStream.length : newsStream.filter((n) => n.track === t).length,
    }));
  } else if (state.view === "vault") {
    els.sidebarTitle.textContent = "资源分组";
    activeVal = state.vaultType;
    const typeMap = [
      { id: "all", label: "全部资源", icon: "grid" },
      { id: "domestic", label: "国产模型与 API", icon: "spark" },
      { id: "coding", label: "AI 工作台", icon: "code" },
      { id: "global", label: "海外与聚合", icon: "radio" },
      { id: "opensource", label: "开源项目", icon: "book" },
      { id: "research", label: "科研与学习", icon: "shield" },
    ];
    facets = typeMap.map((t) => ({
      id: t.id,
      label: t.label,
      icon: getCategoryIcon(t.icon),
      count: t.id === "all" ? vault.length : vault.filter((v) => v.type === t.id).length,
    }));
  }

  els.sidebarFacets.innerHTML = facets
    .map(
      (f) => `
      <button type="button" class="facet-item ${f.id === activeVal ? "active" : ""}" data-facet="${escapeHtml(f.id)}">
        <span class="facet-left">${f.icon}<span>${escapeHtml(f.label)}</span></span>
        <span class="facet-count">${f.count}</span>
      </button>`
    )
    .join("");

  const currentFacet = facets.find((f) => f.id === activeVal) || facets[0];
  els.mobileCatLabel.textContent = `${currentFacet.label} (${currentFacet.count})`;
  els.mobileCatMenu.innerHTML = facets
    .map(
      (f) => `
      <button type="button" class="menu-item ${f.id === activeVal ? "active" : ""}" data-facet="${escapeHtml(f.id)}">
        <span>${escapeHtml(f.label)}</span>
        <span class="mono">${f.count}</span>
      </button>`
    )
    .join("");
}

/* Archive Filtering & Sorting */
function getFilteredEntries() {
  let list = [...state.data.entries];
  if (state.category !== "all") {
    list = list.filter((e) => e.category === state.category);
  }
  if (state.scope === "recent") {
    list = list.filter(isRecent);
  } else if (state.scope === "saved") {
    list = list.filter((e) => state.saved.has(e.id));
  }
  if (state.impact !== "all") {
    list = list.filter((e) => e.impact === state.impact);
  }
  if (state.tag) {
    list = list.filter((e) => e.tags.includes(state.tag));
  }

  if (state.sort === "newest") {
    list.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  } else if (state.sort === "oldest") {
    list.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  } else {
    list.sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
      if (isRecent(a) !== isRecent(b)) return isRecent(a) ? -1 : 1;
      if (a.impact !== b.impact) return a.impact === "S" ? -1 : 1;
      return b.eventDate.localeCompare(a.eventDate);
    });
  }
  return list;
}

function renderFilterUI() {
  const tagCounts = new Map();
  state.data.entries.forEach((e) =>
    e.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1))
  );
  const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18);
  els.tagPills.innerHTML = topTags
    .map(
      ([tag]) =>
        `<button type="button" class="tag-pill ${state.tag === tag ? "active" : ""}" aria-pressed="${state.tag === tag}" data-filter-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
    )
    .join("");

  els.scopeSegmented.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.scope === state.scope));
  els.impactSegmented.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.impact === state.impact));
  els.freshnessPill.classList.toggle("active", state.scope === "recent");
  els.freshnessPill.setAttribute("aria-pressed", String(state.scope === "recent"));

  const activeCount =
    (state.scope !== "all" ? 1 : 0) +
    (state.impact !== "all" ? 1 : 0) +
    (state.tag ? 1 : 0);
  els.filterActiveBadge.textContent = String(activeCount);
  els.filterActiveBadge.classList.toggle("hidden", activeCount === 0);
  els.filterToggleBtn.classList.toggle("active", activeCount > 0);

  els.layoutSwitcher.querySelectorAll(".layout-btn").forEach((btn) => {
    const active = btn.dataset.layout === state.layout;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  const sortLabels = { priority: "默认", newest: "最新", oldest: "最早" };
  els.sortLabel.textContent = sortLabels[state.sort] || "默认";
  els.sortMenu.querySelectorAll(".menu-item").forEach((b) => b.classList.toggle("active", b.dataset.sort === state.sort));

  const chips = [];
  if (state.scope === "recent") chips.push({ label: "范围：近 3 日动态", clear: "scope" });
  if (state.scope === "saved") chips.push({ label: "范围：我的收藏", clear: "scope" });
  if (state.impact !== "all") chips.push({ label: `等级：${state.impact} 级`, clear: "impact" });
  if (state.tag) chips.push({ label: `标签：#${state.tag}`, clear: "tag" });

  if (state.view === "archive" && chips.length) {
    els.activeFilterStrip.classList.remove("hidden");
    els.activeFilterStrip.innerHTML =
      chips
        .map(
          (c) =>
            `<button type="button" class="active-chip" data-clear-chip="${c.clear}"><span>${escapeHtml(c.label)}</span><span aria-hidden="true">×</span></button>`
        )
        .join("") +
      `<button type="button" class="inline-link" data-clear-chip="all">清空筛选</button>`;
  } else {
    els.activeFilterStrip.classList.add("hidden");
    els.activeFilterStrip.innerHTML = "";
  }
  updateSavedBadge();
}

/* Render Views */
function renderCardHTML(entry) {
  const saved = state.saved.has(entry.id);
  const tone = `tone-${entry.badgeTone || "emerald"}`;
  const quickLinks = (entry.links || [])
    .slice(0, 2)
    .map(
      (l) =>
        `<a class="card-ext-link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" data-stop-card>${escapeHtml(l.label)} ↗</a>`
    )
    .join("");

  return `
    <article class="archive-card ${entry.isPinned ? "is-pinned" : ""}">
      <div>
        <div class="card-top">
          ${sourcePill(entry)}
          <div class="card-top-right">
            <span class="tone-pill ${tone}">${escapeHtml(entry.badge)}</span>
            <button type="button" class="card-bookmark ${saved ? "is-saved" : ""}" data-save-id="${escapeHtml(entry.id)}" data-stop-card aria-label="${saved ? "取消收藏" : "收藏"}">
              <svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M5.5 3.2H14.5C15.1 3.2 15.5 3.6 15.5 4.2V16.8L10 13.5L4.5 16.8V4.2C4.5 3.6 4.9 3.2 5.5 3.2Z" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </div>
        <h3 class="card-title"><button type="button" class="entry-title-btn" data-open-entry="${escapeHtml(entry.id)}">${escapeHtml(entry.title)}</button></h3>
        <p class="card-summary" style="margin-top:8px">${escapeHtml(entry.summary)}</p>
      </div>
      <div>
        <div class="card-tags">
          ${entry.tags
            .slice(0, 4)
            .map((t) => `<button type="button" class="card-tag" data-filter-tag="${escapeHtml(t)}" data-stop-card>#${escapeHtml(t)}</button>`)
            .join("")}
        </div>
        <div class="card-foot" style="margin-top:11px">
          <div class="card-date-wrap">${dateLine(entry)}</div><div class="card-quick-links">${quickLinks}</div>
        </div>
      </div>
    </article>`;
}

function renderArchiveView() {
  const list = getFilteredEntries();
  state.readerList = list;
  renderFilterUI();

  if (!list.length) {
    els.viewStage.innerHTML = `
      <div class="empty-state">
        <p>当前筛选条件下暂无匹配档案</p>
        <button type="button" class="btn btn-ink" data-clear-chip="all">重置全部筛选</button>
      </div>`;
    return;
  }

  if (state.layout === "gallery") {
    els.viewStage.innerHTML = `<div class="archive-grid">${list.map(renderCardHTML).join("")}</div>`;

  } else if (state.layout === "almanac") {
    els.viewStage.innerHTML = `
      <div class="archive-list">
        ${list
          .map((e) => {
            const saved = state.saved.has(e.id);
            return `
            <article class="almanac-row">
              <div class="date-meta">${dateLine(e)}</div>
              ${sourcePill(e)}
              <div style="min-width:0">
                <h3 class="almanac-row-title"><button type="button" class="entry-title-btn" data-open-entry="${escapeHtml(e.id)}">${escapeHtml(e.title)}</button></h3>
                <div class="almanac-row-sub">${escapeHtml(e.summary)}</div>
              </div>
              <button type="button" class="card-bookmark ${saved ? "is-saved" : ""}" data-save-id="${escapeHtml(e.id)}" data-stop-card aria-label="收藏">
                <svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M5.5 3.2H14.5C15.1 3.2 15.5 3.6 15.5 4.2V16.8L10 13.5L4.5 16.8V4.2C4.5 3.6 4.9 3.2 5.5 3.2Z" stroke-linejoin="round"/></svg>
              </button>
            </article>`;
          })
          .join("")}
      </div>`;

  } else {
    const groups = new Map();
    list.forEach((e) => {
      if (!groups.has(e.eventDate)) groups.set(e.eventDate, []);
      groups.get(e.eventDate).push(e);
    });
    els.viewStage.innerHTML = `
      <div class="chronicle-wrap">
        ${[...groups.entries()]
          .map(
            ([date, items]) => `
          <div>
            <div class="chronicle-group-date mono">${escapeHtml(date)} · ${items.length} 条</div>
            <div class="chronicle-cards">${items.map(renderCardHTML).join("")}</div>
          </div>`
          )
          .join("")}
      </div>`;

  }
}

function renderNewsView() {
  const list = state.data.newsStream
    .filter((item) => state.newsTrack === "all" || item.track === state.newsTrack)
    .sort((a,b) => b.eventDate.localeCompare(a.eventDate));
  state.readerList = list.map((n) => state.data.entries.find((e) => e.id === n.entryId));
  els.viewStage.innerHTML = `
    <div class="news-hero-strip"><div><h2>AI 时事</h2><p>按事件日期排列。打开标题可读原文要点。</p></div></div>
    <div class="news-stream">
      ${list.map((n) => `
        <article class="news-item" data-result-id="${escapeHtml(n.id)}">
          <div class="news-time-col"><span class="date-meta">${dateLine(n)}</span><span class="news-track">${escapeHtml(n.track)}</span>${sourcePill(n)}</div>
          <div>
            <h3 class="news-headline"><button type="button" class="entry-title-btn" data-open-entry="${escapeHtml(n.entryId)}">${escapeHtml(n.headline)}</button></h3>
            <p class="news-brief">${escapeHtml(n.brief)}</p>
            ${externalLink(n.sourceUrl,n.sourceLabel,"card-ext-link")}
          </div>
        </article>`).join("")}
    </div>`;
}

function renderVaultView() {
  const list = state.data.vault.filter((item) => state.vaultType === "all" || item.type === state.vaultType);
  els.viewStage.innerHTML = `
    <div class="news-hero-strip"><div><h2>资源库</h2><p>官方控制台、模型仓库与学习资料。</p></div></div>
    <div class="vault-grid">${list.map((v) => `
      <article class="vault-card" data-result-id="${escapeHtml(v.id)}" tabindex="-1">
        <div class="vault-head">
          <div><div class="date-meta">${escapeHtml(v.typeLabel)}</div><h3 class="vault-title">${escapeHtml(v.name)}</h3></div>
          <span class="tone-pill tone-${v.isAffiliate ? "amber" : "emerald"}">${escapeHtml(v.badge)}</span>
        </div>
        <p class="vault-desc">${escapeHtml(v.desc)}</p>
        ${v.isAffiliate ? `<p class="affiliate-disclosure">${escapeHtml(v.disclosure)}</p>` : ""}
        <div class="vault-foot">
          <div class="decision-links">
            ${externalLink(v.url,v.isAffiliate ? "官网入口" : "直达入口","btn btn-ink")}
            ${externalLink(v.secondaryUrl,v.secondaryLabel || "详情")}
            ${externalLink(v.docsUrl,"价格与规则")}
            ${externalLink(v.inviteUrl,"邀请入口")}
          </div>
          <button type="button" class="inline-link" data-copy-url="${escapeHtml(v.url)}">复制网址</button>
        </div>
      </article>`).join("")}
    </div>`;
}

const matrixLabels = {
  "domestic-api": "国内可用 API（30 秒选型）",
  models: "国内外主力模型对比",
  tools: "AI Coding 工具选型",
};

function renderMatrixView() {
  const { domesticApis, models, tools, scenarios } = state.data.matrix;
  const domestic = state.matrixTab === "domestic-api";
  const isTools = state.matrixTab === "tools";
  const list = (domestic ? domesticApis : isTools ? tools : models)
    .filter((item) => domestic || state.matrixScenario === "all" || item.scenarios.includes(state.matrixScenario));
  const columns = [
    ["名称与代表模型", (row) => `<div class="matrix-name">${escapeHtml(row.name)}</div>
      ${row.isAffiliate ? '<span class="tone-pill tone-amber">含邀请链接</span>' : ""}
      <div class="matrix-vendor">${escapeHtml(row.representativeModel || row.vendor || row.platform)}</div>
      ${domestic ? "" : `<div class="matrix-vendor">${escapeHtml(isTools ? row.models : `${row.context} · ${row.license}`)}</div>`}`],
    ["参考价格", (row) => `<div>${escapeHtml(row.pricing)}</div><div class="date-meta">${escapeHtml(row.currency)}${domestic && row.id !== "modelscope" ? " · 元／百万 Token" : ""} · 核验 <time>${escapeHtml(row.verifiedAt)}</time></div>`],
    ...(domestic || isTools ? [
      ["注册与实名门槛", (row) => `${row.availability ? `<strong class="matrix-availability">${escapeHtml(row.availability)}</strong>` : ""}${escapeHtml(row.signupBarrier)}`],
      ["免费额度与限制", (row) => escapeHtml(row.freeTier)],
    ] : [["适用场景", (row) => escapeHtml(row.bestFor)]]),
    ["什么情况不推荐", (row) => `<p class="decision-warning">${escapeHtml(row.notFor)}</p>`],
    ["官方与文档", (row) => `<div class="decision-links">
      ${externalLink(row.officialUrl || row.linkUrl, domestic ? "官方申请" : row.linkLabel || "官网入口","btn btn-ink")}
      ${row.pricingUrl !== (row.officialUrl || row.linkUrl) ? externalLink(row.pricingUrl,"计费文档") : ""}
      ${externalLink(row.quotaUrl,"免费规则")}
      ${externalLink(row.docsUrl,"接入文档")}
      ${externalLink(row.altUrl,row.altLabel || "备用入口")}
      ${externalLink(row.guideUrl,"四步指南")}
      ${externalLink(row.inviteUrl,"邀请入口")}
    </div>`],
  ];

  els.viewStage.innerHTML = `
    <div class="news-hero-strip"><div><h2>选型矩阵</h2><p>实时价格以官方计费页为准。开通前确认所选地域、模型和当前账户额度。</p></div></div>
    <div class="matrix-controls">
      <div class="matrix-tabs" role="group" aria-label="选型类型">
        ${Object.entries(matrixLabels).map(([id,label]) => `<button type="button" class="matrix-tab ${id === state.matrixTab ? "active" : ""}" data-matrix-tab="${id}" aria-pressed="${id === state.matrixTab}">${label}</button>`).join("")}
      </div>
      ${domestic ? "" : `<div class="matrix-scenarios" role="group" aria-label="按场景筛选">${scenarios.filter((s) => s.id === "all" || (isTools ? tools : models).some((row) => row.scenarios.includes(s.id))).map((s) => `<button type="button" class="tag-pill ${s.id === state.matrixScenario ? "active" : ""}" data-matrix-scenario="${s.id}" aria-pressed="${s.id === state.matrixScenario}">${escapeHtml(s.label)}</button>`).join("")}</div>`}
    </div>
    <div class="decision-table-wrap">
      <table class="matrix-table decision-table" role="table" aria-label="${matrixLabels[state.matrixTab]}">
        <thead role="rowgroup"><tr role="row">${columns.map(([title]) => `<th role="columnheader" scope="col">${title}</th>`).join("")}</tr></thead>
        <tbody role="rowgroup">${list.map((row) => `
          <tr class="matrix-row" role="row" data-result-id="${escapeHtml(row.id)}" tabindex="-1">
            ${columns.map(([title,render], i) => `<${i === 0 ? "th scope=\"row\" role=\"rowheader\"" : "td role=\"cell\""} data-label="${title}">${render(row)}
              ${i === 0 && row.isAffiliate ? `<p class="affiliate-disclosure">${escapeHtml(row.disclosure)}</p>` : ""}
            </${i === 0 ? "th" : "td"}>`).join("")}
          </tr>`).join("")}
        </tbody>
      </table>
    </div>`;
}

function renderBenchmarksView() {
  const { intro, boards, recipes } = state.data.benchmarks;
  els.viewStage.innerHTML = `
    <div class="news-hero-strip">
      <div>
        <h2>权威大模型排行榜与基准导航</h2>
        <p>${escapeHtml(intro)}</p>
      </div>
      <span class="source-type">收录 ${boards.length} 大一手榜单</span>
    </div>
    <div class="bench-grid">
      ${boards
        .map(
          (b) => `
        <article class="bench-card" data-result-id="${escapeHtml(b.id)}" tabindex="-1">
          <div style="display:flex;flex-direction:column;gap:10px">
            <div class="bench-head">
              <h3 class="bench-title">${escapeHtml(b.name)}</h3>
              <span class="tone-pill tone-${escapeHtml(b.tone || "emerald")}">${escapeHtml(b.scope)}</span>
            </div>
            <p class="bench-what">${escapeHtml(b.what)}</p>
            <p class="bench-tip">${escapeHtml(b.tip)}</p>
          </div>
          <p class="decision-warning"><strong>这个榜测不到什么</strong>${escapeHtml(b.blindspot)}</p>
          <div class="bench-foot">
            <a class="btn btn-ink" style="height:33px;font-size:12.5px" href="${escapeHtml(b.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(b.cta)}</a>
            <button type="button" class="inline-link" data-copy-url="${escapeHtml(b.url)}">复制榜址</button>
          </div>
        </article>`
        )
        .join("")}
    </div>
    <section class="recipe-panel">
      <h3>选模型该看哪张榜？速查对照</h3>
      <div class="recipe-grid">
        ${recipes
          .map(
            (r) => `
          <div class="recipe-item">
            <div class="recipe-goal">${escapeHtml(r.goal)}</div>
            <span class="recipe-watch">优先看：${escapeHtml(r.watch)}</span>
            <p class="recipe-note">${escapeHtml(r.note)}</p>
          </div>`
          )
          .join("")}
      </div>
    </section>`;
}

function renderActiveView() {
  const hasFacets = ["archive", "news", "vault"].includes(state.view);
  document.querySelector("#hero-workbench").hidden = state.view !== "archive";
  document.querySelector("#sidebar").hidden = !hasFacets;
  els.workspaceBar.hidden = !hasFacets;
  els.appShell.classList.toggle("wide-stage", !hasFacets);
  els.freshnessPill.hidden = state.view !== "archive";
  els.archiveControls.hidden = state.view !== "archive";
  syncViewTabs();
  if (hasFacets) renderSidebar();
  const renderers = {archive: renderArchiveView, news: renderNewsView, vault: renderVaultView, matrix: renderMatrixView, benchmarks: renderBenchmarksView};
  renderers[state.view]();
  updateSavedBadge();
  reflectBookmarks();
  requestAnimationFrame(updateProgress);
}

const filterKeys = ["category", "vaultType", "newsTrack", "matrixScenario", "layout", "scope", "impact", "tag", "sort"];
const viewSnapshots = new Map();
let readerFocus = null;
let paletteFocus = null;
let searchSelection = null;

function getRoute() {
  const [part, value] = location.hash.slice(1).split("/");
  if (part === "entry" && state.data.entries.some((entry) => entry.id === value)) return {part, value};
  if (part === "matrix") return {part, value: Object.hasOwn(matrixLabels,value) ? value : "domestic-api"};
  return {part: VALID_VIEWS.includes(part) ? part : "archive", value: null};
}

function viewHash(view = state.view, tab = state.matrixTab) {
  return view === "matrix" ? `#matrix/${tab}` : `#${view}`;
}

function filtersSnapshot() {
  return Object.fromEntries(filterKeys.map((key) => [key,state[key]]));
}

function saveHistoryPosition() {
  if (state.readerEntryId) return;
  const hash = viewHash();
  const snapshot = { almanacView: hash, filters: filtersSnapshot(), scrollY: window.scrollY };
  history.replaceState(snapshot, "", hash);
  viewSnapshots.set(hash, snapshot);
}

function switchView(view, {tab = "domestic-api", resultId, firstRow = false, useFilters, top = false} = {}) {
  if (!state.data || !VALID_VIEWS.includes(view)) return;
  const hash = viewHash(view,tab);
  const sameView = view === state.view && (view !== "matrix" || tab === state.matrixTab) && !state.readerEntryId;
  saveHistoryPosition();
  if (!sameView) {
    const remembered = viewSnapshots.get(hash);
    if (remembered) {
      const keys = {archive:["category","scope","impact","tag","sort","layout"],vault:["vaultType"],news:["newsTrack"],matrix:["matrixScenario"]};
      for (const key of (keys[view] || [])) state[key] = remembered.filters[key];
    } else if (view === "matrix") {
      state.matrixScenario = "all";
    }
    hideReader(false);
    state.view = view;
    if (view === "matrix") state.matrixTab = tab;
  }
  if (useFilters) Object.assign(state,useFilters);
  closePopovers();
  if (!sameView || useFilters) renderActiveView();
  if (!sameView) {
    history.pushState({almanacView:hash,filters:filtersSnapshot(),scrollY:0}, "", hash);
    window.scrollTo({ top: 0, behavior: "instant" });
  } else if (top) {
    window.scrollTo({ top: 0, behavior: state.reduceMotion ? "instant" : "smooth" });
  }
  const result = resultId ? els.viewStage.querySelector(`[data-result-id="${CSS.escape(resultId)}"]`) : null;
  const row = firstRow ? els.viewStage.querySelector(".matrix-row") : null;
  const target = result || row;
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({block:"start",behavior:state.reduceMotion ? "instant" : "smooth"});
    target.classList.add("result-highlight");
  }
}

function setModalBackground(inert) {
  [els.topbar, document.querySelector("#ticker-bar"), document.querySelector("#top")].forEach((element) => {
    element.inert = inert;
  });
  document.body.classList.toggle("modal-open", inert);
}

function openReader(entryId, trigger = document.activeElement, fromHistory = false) {
  const entry = state.data.entries.find((e) => e.id === entryId);
  if (!entry || entry.id === state.readerEntryId) return;
  if (!fromHistory) {
    if (!state.readerEntryId) {
      saveHistoryPosition();
      readerFocus = trigger;
    }
    const depth = (history.state?.readerDepth || 0) + 1;
    const baseScrollY = depth === 1 ? window.scrollY : history.state.baseScrollY;
    history.pushState({readerDepth:depth, baseView:viewHash(), baseScrollY, filters:filtersSnapshot()}, "", `#entry/${entry.id}`);
  }
  state.readerEntryId = entry.id;
  if (!state.readerList.some((e) => e.id === entry.id)) state.readerList = state.data.entries;

  els.readerSource.textContent = entry.sourceType;
  els.readerBadge.textContent = entry.isAffiliate ? "含邀请链接" : entry.badge;
  els.readerBadge.className = `tone-pill tone-${entry.isAffiliate ? "amber" : entry.badgeTone || "emerald"}`;
  els.readerImpact.textContent = `${entry.impact} 级关注`;
  els.readerTitle.textContent = entry.title;
  els.readerDate.innerHTML = dateLine(entry);
  els.readerSummary.textContent = entry.summary;
  const note = entry.disclosure || entry.caveat;
  els.readerCaveat.classList.toggle("hidden", !note);
  els.readerCaveatText.textContent = note || "";
  els.readerDetails.innerHTML = entry.details.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  els.readerCopyBox.classList.toggle("hidden", !entry.copyBox);
  if (entry.copyBox) {
    els.readerCopyLabel.textContent = entry.copyBox.label;
    els.readerCopyValue.textContent = entry.copyBox.value;
  }
  els.readerLinksSection.classList.toggle("hidden", !entry.links.length);
  els.readerLinks.innerHTML = entry.links.map((l) => externalLink(l.url,l.label)).join("");
  els.readerTags.innerHTML = entry.tags.map((tag) => `<button type="button" class="tag-pill" data-reader-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`).join("");
  els.readerScroll.scrollTop = 0;
  const index = state.readerList.findIndex((e) => e.id === entry.id);
  els.readerPrevBtn.disabled = index <= 0;
  els.readerNextBtn.disabled = index >= state.readerList.length - 1;

  els.detailReader.classList.remove("hidden");
  setModalBackground(true);
  reflectBookmarks();
  els.readerCloseBtn.focus({preventScroll:true});
}

function hideReader(restoreFocus = true) {
  if (els.detailReader.classList.contains("hidden")) return null;
  state.readerEntryId = null;
  els.detailReader.classList.add("hidden");
  setModalBackground(false);
  const focus = readerFocus;
  readerFocus = null;
  if (restoreFocus) (focus?.isConnected ? focus : els.cmdTriggerBtn).focus({preventScroll:true});
  return focus;
}

function closeReader() {
  if (!state.readerEntryId) return;
  if (history.state?.readerDepth) history.go(-history.state.readerDepth);
  else hideReader();
}

function goFromReaderToTag(tag) {
  const hash = "#archive";
  hideReader(false);
  state.view = "archive";
  Object.assign(state,{tag,category:"all",scope:"all",impact:"all"});
  history.replaceState({almanacView:hash, filters:filtersSnapshot(), scrollY:0}, "", hash);
  renderActiveView();
  els.viewStage.querySelector(".entry-title-btn")?.focus({preventScroll:true});
  els.viewStage.scrollIntoView({block:"start",behavior:state.reduceMotion ? "instant" : "smooth"});
}

function handleHistory(event) {
  if (!state.data) return;
  const route = getRoute();
  const snapshot = event.state;
  if (!snapshot?.searchOpen) hidePalette();
  if (route.part === "entry") {
    if (!state.readerEntryId && snapshot?.baseView && snapshot.baseView !== viewHash()) {
      const [view, tab] = snapshot.baseView.slice(1).split("/");
      state.view = view;
      if (tab) state.matrixTab = tab;
      if (snapshot.filters) Object.assign(state,snapshot.filters);
      renderActiveView();
    }
    readerFocus ||= document.activeElement;
    openReader(route.value, null, true);
    return;
  }
  const focus = hideReader(false);
  const filtersChanged = snapshot?.filters && filterKeys.some((key) => state[key] !== snapshot.filters[key]);
  if (snapshot?.filters) Object.assign(state,snapshot.filters);
  if (route.part !== state.view || (route.value && route.value !== state.matrixTab) || filtersChanged) {
    state.view = route.part;
    if (route.value) state.matrixTab = route.value;
    renderActiveView();
  }
  closePopovers();
  const restoredHash = location.hash;
  // Wait for Chromium to finish its native history traversal before restoring the view.
  requestAnimationFrame(() => {
    if (location.hash !== restoredHash) return;
    window.scrollTo({top:snapshot?.scrollY || 0,behavior:"instant"});
    if (snapshot?.searchOpen) showPalette();
    const action = searchSelection;
    searchSelection = null;
    action?.();
  });
  if (focus) {
    const replacement = focus.dataset.openEntry && document.querySelector(`[data-open-entry="${CSS.escape(focus.dataset.openEntry)}"]:not([aria-hidden])`);
    (focus.isConnected ? focus : replacement || els.cmdTriggerBtn).focus({preventScroll:true});
  }
}

function navigateReader(delta) {
  const index = state.readerList.findIndex((e) => e.id === state.readerEntryId);
  const next = state.readerList[index + delta];
  if (next) openReader(next.id);
}

function permalink() {
  return `${location.origin}${location.pathname}#entry/${state.readerEntryId}`;
}

function copyWeChatDigest() {
  const entry = state.data.entries.find((e) => e.id === state.readerEntryId);
  if (!entry) return;
  const primary = entry.links.find((link) => link.primary) || entry.links[0];
  copyText([
    entry.title,
    `事件 ${entry.eventDate} · 核验 ${entry.verifiedAt} · ${entry.sourceType}`,
    entry.summary,
    ...entry.details.slice(0,3).map((line) => `• ${line}`),
    entry.disclosure,
    `图鉴全文：${permalink()}`,
    primary && `一手来源：${primary.url}`,
  ].filter(Boolean).join("\n"), "已复制转发文案");
}

const searchLabels = {
  all:"全部", "domestic-api":"国内 API", archive:"档案", news:"时事", vault:"资源库", tools:"工具与模型", benchmarks:"榜单",
};

function makeSearchIndex(data) {
  const { entries, newsStream, vault, matrix, benchmarks } = data;
  const open = (id) => openReader(id,document.activeElement);
  const locate = (view, id, options) => switchView(view, { resultId:id, ...options });
  return [
    ...matrix.domesticApis.map((x) => ({ group:"domestic-api", title:x.name, sub:x.representativeModel, tags:"国内直连 国内 API 国产 开放平台 " + x.representativeModel, body:[x.pricing,x.signupBarrier,x.freeTier,x.notFor].join(" "), action:() => locate("matrix",x.id,{tab:"domestic-api"}) })),
    ...entries.map((x) => ({group:"archive", title:x.title, sub:x.sourceType, tags:x.tags.join(" "), body:[x.summary,...x.details].join(" "), domesticGuide:x.id === "domestic-free-api-guide", action:() => open(x.id)})),
    ...newsStream.map((x) => ({group:"news", title:x.headline, sub:x.eventDate, tags:`${x.track} ${x.sourceType}`, body:x.brief, action:() => open(x.entryId)})),
    ...vault.map((x) => ({group:"vault", title:x.name, sub:x.typeLabel, tags:`${x.typeLabel} ${x.tags.join(" ")}`, body:x.desc, action:() => locate("vault",x.id,{useFilters:{vaultType:"all"}})})),
    ...[["models",matrix.models],["tools",matrix.tools]].flatMap(([tab,items]) => items.map((x) => ({
      group:"tools", title:x.name, sub:tab === "tools" ? "AI Coding 工具" : "主力模型",
      tags:[x.vendor,x.models,x.platform,...x.scenarios.map((id) => matrix.scenarios.find((s)=>s.id===id)?.label)].join(" "),
      body:[x.bestFor,x.freeTier,x.pricing,x.notFor].join(" "), action:() => locate("matrix",x.id,{tab,useFilters:{matrixScenario:"all"}}),
    }))),
    ...benchmarks.boards.map((x) => ({group:"benchmarks", title:x.name, sub:x.scope, tags:x.scope, body:`${x.what} ${x.blindspot}`, action:() => locate("benchmarks",x.id)})),
  ];
}

function search(query) {
  const normalize = (value) => value.normalize("NFKC").toLowerCase().trim();
  const term = normalize(query);
  const words = term.split(/\s+/);
  const domesticIntent = /国内\s*(?:直连|可用|api)/i.test(term);
  return state.searchIndex
    .filter((item) => state.searchCategory === "all" || item.group === state.searchCategory)
    .map((item) => {
      const title = normalize(item.title);
      const tags = normalize(`${item.tags} ${searchLabels[item.group]}`);
      const body = normalize(item.body);
      const includes = (text) => words.every((word) => text.includes(word));
      let score = !term ? 1 : title === term ? 100 : title.startsWith(term) ? 80 : includes(title) ? 60 : includes(tags) ? 35 : includes(body) ? 15 : 0;
      if (domesticIntent && (item.group === "domestic-api" || item.domesticGuide)) score += 200;
      return {item,score};
    })
    .filter(({score}) => score > 0)
    .sort((a,b) => b.score - a.score)
    .slice(0,24)
    .map(({item}) => item);
}

function renderPaletteResults() {
  els.cmdClearBtn.classList.toggle("hidden",!els.cmdInput.value);
  state.paletteItems = search(els.cmdInput.value);
  state.paletteIndex = 0;
  els.cmdResults.innerHTML = state.paletteItems.map((item,index) => `
    <button class="palette-result ${index === 0 ? "highlighted" : ""}" type="button" data-pal-idx="${index}" data-search-group="${item.group}">
      ${sourcePill({sourceType:searchLabels[item.group]})}
      <span class="palette-result-text"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.sub)}</small></span>
      <span aria-hidden="true">→</span>
    </button>`).join("") || '<p class="palette-empty" role="status">没有匹配结果。试试模型名或切回全部。</p>';
  els.cmdResults.scrollTop = 0;
  document.querySelectorAll("[data-search-filter]").forEach((button) => {
    button.setAttribute("aria-pressed",String(button.dataset.searchFilter === state.searchCategory));
  });
}

function openPalette(trigger = document.activeElement) {
  if (!state.data || state.readerEntryId || !els.cmdPalette.classList.contains("hidden")) return;
  saveHistoryPosition();
  history.pushState({...history.state,searchOpen:true}, "", viewHash());
  showPalette(trigger);
}

function showPalette(trigger = document.activeElement) {
  if (!els.cmdPalette.classList.contains("hidden")) return;
  paletteFocus = trigger instanceof HTMLElement && trigger !== document.body ? trigger : els.cmdTriggerBtn;
  els.cmdPalette.classList.remove("hidden");
  setModalBackground(true);
  state.searchCategory = "all";
  els.cmdInput.value = "";
  renderPaletteResults();
  els.cmdInput.focus({preventScroll:true});
}

function closePalette(action) {
  if (els.cmdPalette.classList.contains("hidden")) return;
  if (history.state?.searchOpen) {
    searchSelection = action || null;
    history.back();
    return;
  }
  hidePalette();
  action?.();
}

function hidePalette() {
  if (els.cmdPalette.classList.contains("hidden")) return;
  els.cmdPalette.classList.add("hidden");
  setModalBackground(false);
  (paletteFocus?.isConnected ? paletteFocus : els.cmdTriggerBtn).focus({preventScroll:true});
  paletteFocus = null;
}

function selectSearchItem(index) {
  const item = state.paletteItems[index];
  if (!item) return;
  closePalette(item.action);
}

function movePaletteHighlight(step) {
  const length = state.paletteItems.length;
  if (!length) return;
  els.cmdResults.querySelector(".highlighted")?.classList.remove("highlighted");
  state.paletteIndex = (state.paletteIndex + step + length) % length;
  const next = els.cmdResults.querySelector(`[data-pal-idx="${state.paletteIndex}"]`);
  next.classList.add("highlighted");
  next.scrollIntoView({block:"nearest"});
}

function cycleFocus(event, dialog) {
  const focusable = [...dialog.querySelectorAll("button:not([disabled]), a[href], input, [tabindex='0']")]
    .filter((element) => element.getClientRects().length > 0);
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || (!event.shiftKey && document.activeElement !== last && dialog.contains(document.activeElement)) ||
      (event.shiftKey && document.activeElement !== first && dialog.contains(document.activeElement))) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

/* Popover Helpers */
function closePopovers() {
  els.filterPopover.classList.add("hidden");
  els.filterToggleBtn.setAttribute("aria-expanded", "false");
  els.sortMenu.classList.add("hidden");
  els.sortBtn.setAttribute("aria-expanded", "false");
  els.mobileCatMenu.classList.add("hidden");
  els.mobileCatBtn.setAttribute("aria-expanded", "false");
}

function bindEvents() {
  const syncNavFade = () => {
    const strip = els.mobileViewSwitcher;
    strip.parentElement.classList.toggle("more-nav",strip.scrollLeft + strip.clientWidth + 2 < strip.scrollWidth);
  };
  els.mobileViewSwitcher.addEventListener("scroll",syncNavFade,{passive:true});
  new ResizeObserver(syncNavFade).observe(els.mobileViewSwitcher);
  const filters = document.querySelector("#search-filters");
  filters.innerHTML = Object.entries(searchLabels)
    .map(([id,label]) => `<button type="button" class="tag-pill" data-search-filter="${id}" aria-pressed="false">${label}</button>`)
    .join("");

  els.brandHome.addEventListener("click", (event) => {
    if (!state.data) return;
    event.preventDefault();
    switchView("archive",{top:true,useFilters:{category:"all",scope:"all",impact:"all",tag:null}});
  });
  [els.viewSwitcher, els.mobileViewSwitcher].forEach((nav) => {
    nav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-view]");
      if (button) switchView(button.dataset.view);
    });
  });
  els.viewSwitcher.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !state.data) return;
    const tabs = [...els.viewSwitcher.querySelectorAll("[data-view]")];
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    switchView(tabs[next].dataset.view);
    tabs[next].focus({preventScroll:true});
  });
  els.themeToggleBtn.addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "obsidian" ? "paper" : "obsidian";
    applyTheme(theme);
    showToast(theme === "obsidian" ? "已切换至黑曜石深色主题" : "已切换至纸墨浅色主题");
  });
  els.navSavedBtn.addEventListener("click", () => {
    switchView("archive",{useFilters:{scope:state.view === "archive" && state.scope === "saved" ? "all" : "saved",category:"all",impact:"all",tag:null}});
  });
  els.freshnessPill.addEventListener("click", () => {
    state.scope = state.scope === "recent" ? "all" : "recent";
    renderArchiveView();
    reflectBookmarks();
  });

  for (const [button,panel] of [[els.filterToggleBtn,els.filterPopover],[els.sortBtn,els.sortMenu],[els.mobileCatBtn,els.mobileCatMenu]]) {
    button.addEventListener("click", () => {
      const open = panel.classList.contains("hidden");
      closePopovers();
      panel.classList.toggle("hidden",!open);
      button.setAttribute("aria-expanded",String(open));
    });
  }
  els.layoutSwitcher.addEventListener("click", (event) => {
    const button = event.target.closest("[data-layout]");
    if (!button) return;
    state.layout = button.dataset.layout;
    try { localStorage.setItem(STORAGE_KEYS.layout,state.layout); } catch {}
    renderArchiveView();
    reflectBookmarks();
  });

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!target.closest(".popover-wrap, .mobile-cat-wrap")) closePopovers();
    const heroAction = target.closest("[data-hero-route]");
    if (heroAction && !state.data) {
      event.preventDefault();
      document.querySelector("#static-api").scrollIntoView({block:"start"});
      return;
    }
    if (!state.data) return;
    if (heroAction && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      const [view,tab] = heroAction.dataset.heroRoute.split("/");
      switchView(view,{tab,firstRow:tab === "domestic-api",useFilters:view === "news" ? {newsTrack:"all"} : undefined});
      return;
    }
    const button = target.closest("button, [data-open-entry]");
    if (!button) return;
    const {saveId, filterTag, readerTag, clearChip, copyUrl, matrixTab, matrixScenario, openEntry, facet, scope, impact, sort, searchFilter, palIdx} = button.dataset;
    if (saveId) {
      toggleSave(saveId);
    } else if (target.closest("[data-stop-card]") && !filterTag) {
      return;
    } else if (facet) {
      const key = {archive:"category",news:"newsTrack",vault:"vaultType"}[state.view];
      state[key] = facet;
      closePopovers();
      renderActiveView();
      (button.closest(".dropdown-menu") ? els.mobileCatBtn : els.sidebarFacets.querySelector(".active"))?.focus({preventScroll:true});
    } else if (scope || impact || sort || filterTag || clearChip || button === els.popoverResetBtn) {
      if (scope) state.scope = scope;
      if (impact) state.impact = impact;
      if (sort) {
        state.sort = sort;
        closePopovers();
        els.sortBtn.focus();
      }
      if (filterTag) state.tag = state.tag === filterTag ? null : filterTag;
      if (["all","scope"].includes(clearChip) || button === els.popoverResetBtn) state.scope = "all";
      if (["all","impact"].includes(clearChip) || button === els.popoverResetBtn) state.impact = "all";
      if (["all","tag"].includes(clearChip) || button === els.popoverResetBtn) state.tag = null;
      if (clearChip === "all") state.category = "all";
      renderActiveView();
      if (!button.isConnected) {
        (filterTag ? els.tagPills.querySelector("[aria-pressed='true']") || els.filterToggleBtn : els.freshnessPill).focus({preventScroll:true});
      }
    } else if (readerTag) {
      goFromReaderToTag(readerTag);
    } else if (copyUrl) {
      copyText(copyUrl,"已复制链接");
    } else if (matrixTab) {
      switchView("matrix",{tab:matrixTab});
      els.viewStage.querySelector("[data-matrix-tab].active").focus({preventScroll:true});
    } else if (matrixScenario) {
      state.matrixScenario = matrixScenario;
      renderMatrixView();
      els.viewStage.querySelector("[data-matrix-scenario].active").focus({preventScroll:true});
    } else if (searchFilter) {
      state.searchCategory = searchFilter;
      renderPaletteResults();
    } else if (palIdx !== undefined) {
      selectSearchItem(Number(palIdx));
    } else if (openEntry) {
      event.preventDefault();
      openReader(openEntry,button);
    }
  });

  els.readerCloseBtn.addEventListener("click", closeReader);
  els.detailReader.addEventListener("click", (event) => {
    if (event.target === els.detailReader) closeReader();
  });
  els.readerBookmarkBtn.addEventListener("click", () => toggleSave(state.readerEntryId));
  els.readerCopyBtn.addEventListener("click", () => copyText(els.readerCopyValue.textContent,"已复制内容"));
  els.readerPrevBtn.addEventListener("click", () => navigateReader(-1));
  els.readerNextBtn.addEventListener("click", () => navigateReader(1));
  els.readerShareBtn.addEventListener("click", copyWeChatDigest);
  document.querySelector("#reader-permalink-btn").addEventListener("click", () => copyText(permalink(),"已复制本文链接"));

  els.cmdTriggerBtn.addEventListener("click", () => openPalette(els.cmdTriggerBtn));
  els.cmdCloseBtn.addEventListener("click", () => closePalette());
  els.cmdClearBtn.addEventListener("click", () => {
    els.cmdInput.value = "";
    renderPaletteResults();
    els.cmdInput.focus();
  });
  els.cmdPalette.addEventListener("click", (event) => {
    if (event.target === els.cmdPalette) closePalette();
  });
  els.cmdInput.addEventListener("input", renderPaletteResults);

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !state.readerEntryId) {
      event.preventDefault();
      if (els.cmdPalette.classList.contains("hidden")) openPalette();
      else closePalette();
      return;
    }
    if (!els.cmdPalette.classList.contains("hidden") && !event.isComposing) {
      if (event.key === "Tab") cycleFocus(event, els.cmdPalette);
      if (event.key === "Escape") closePalette();
      if (event.target === els.cmdInput && ["ArrowDown","ArrowUp","Enter"].includes(event.key)) {
        event.preventDefault();
        if (event.key === "Enter") selectSearchItem(state.paletteIndex);
        else movePaletteHighlight(event.key === "ArrowDown" ? 1 : -1);
      }
    } else if (state.readerEntryId) {
      if (event.key === "Tab") cycleFocus(event, els.detailReader);
      if (event.key === "Escape") closeReader();
      if (["ArrowLeft","ArrowRight"].includes(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
        navigateReader(event.key === "ArrowLeft" ? -1 : 1);
      }
    } else if (event.key === "Escape") {
      const open = document.querySelector("button[aria-expanded='true']");
      closePopovers();
      open?.focus({preventScroll:true});
    }
  });
  window.addEventListener("popstate",handleHistory);
  window.addEventListener("scroll",updateProgress,{passive:true});
}

async function loadData() {
  const retry = document.querySelector("#retry-data");
  if (retry) retry.disabled = true;
  let data;
  try {
    const response = await fetch("./data/almanac.json?v=20261207d", {cache:"no-cache"});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
    if (!Array.isArray(data.entries) || !Array.isArray(data.matrix?.domesticApis) || !Array.isArray(data.spotlight?.week)) throw new Error("数据格式无效");
  } catch {
    els.viewStage.innerHTML = `<div class="empty-state load-error" role="alert">
      <p>暂时无法读取图鉴数据。请检查网络后重新加载，也可先使用上方的国内 API 速查。</p>
      <button type="button" class="btn btn-accent" id="retry-data">重新加载</button>
    </div>`;
    const nextRetry = document.querySelector("#retry-data");
    nextRetry.addEventListener("click",loadData);
    if (retry) nextRetry.focus();
    return;
  }
  state.data = data;
  updateHero();
  setupTicker();
  state.searchIndex = makeSearchIndex(data);
  const route = getRoute();
  const snapshot = history.state;
  const savedReader = route.part === "entry" && snapshot?.readerDepth && snapshot.baseView;
  if (savedReader) {
    const [view, tab] = snapshot.baseView.slice(1).split("/");
    state.view = view;
    if (tab) state.matrixTab = tab;
  } else if (route.part !== "entry") {
    state.view = route.part;
    if (route.value) state.matrixTab = route.value;
  }
  if (snapshot?.filters && (snapshot.almanacView === viewHash() || savedReader)) Object.assign(state,snapshot.filters);
  const initialY = savedReader ? snapshot.baseScrollY : snapshot?.almanacView === viewHash() ? snapshot.scrollY : 0;
  renderActiveView();
  window.scrollTo({top:initialY || 0,behavior:"instant"});
  if (route.part === "entry") {
    const trigger = els.viewStage.querySelector(`[data-open-entry="${CSS.escape(route.value)}"]`);
    readerFocus = trigger || els.cmdTriggerBtn;
    openReader(route.value,readerFocus,Boolean(savedReader));
  } else if (snapshot?.searchOpen) {
    showPalette(els.cmdTriggerBtn);
  } else {
    saveHistoryPosition();
    if (retry) (els.viewStage.querySelector(".entry-title-btn, .matrix-tab, a") || els.cmdTriggerBtn).focus({preventScroll:true});
  }
}

function init() {
  history.scrollRestoration = "manual";
  initPreferences();
  buildMobileNav();
  bindEvents();
  loadData();
}

document.addEventListener("DOMContentLoaded",init);
