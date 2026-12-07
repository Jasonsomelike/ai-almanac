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
  matrixTab: "models",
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
  paletteItems: [],
  reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};

let viewTriggers = [];
let tickerTween = null;
let toastTimer = null;
let progressTrigger = null;

const els = {
  topbar: document.querySelector("#site-topbar"),
  brandHome: document.querySelector("#brand-home"),
  viewSwitcher: document.querySelector("#view-switcher"),
  mobileViewSwitcher: document.querySelector("#mobile-view-switcher"),
  readingProgressBar: document.querySelector("#reading-progress-bar"),
  tickerTrack: document.querySelector("#ticker-track"),
  tickerToNews: document.querySelector("#ticker-to-news"),
  bentoSpotlight: document.querySelector("#bento-spotlight"),
  bentoKicker: document.querySelector("#bento-kicker"),
  bentoHeadline: document.querySelector("#bento-headline"),
  bentoSummary: document.querySelector("#bento-summary"),
  bentoReadBtn: document.querySelector("#bento-read-btn"),
  bentoPulseList: document.querySelector("#bento-pulse-list"),
  pulseOpenNews: document.querySelector("#pulse-open-news"),
  wbCopyBtn: document.querySelector("#wb-copy-btn"),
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
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    showToast(successMsg);
    return true;
  } catch {
    showToast("复制失败，请手动复制");
    return false;
  } finally {
    ta.remove();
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
  renderActiveView(false);
}

/* Mobile View Switcher Sync */
function buildMobileNav() {
  const buttons = [...els.viewSwitcher.querySelectorAll(".view-tab")];
  els.mobileViewSwitcher.innerHTML = buttons
    .map((btn) => {
      const view = btn.dataset.view;
      const label = btn.querySelector("span").textContent;
      const svg = btn.querySelector("svg").outerHTML;
      return `<button type="button" class="view-tab ${view === state.view ? "active" : ""}" data-view="${view}">${svg}<span>${escapeHtml(label)}</span></button>`;
    })
    .join("");
}

function syncViewTabs() {
  document.querySelectorAll(".view-tab[data-view]").forEach((btn) => {
    const isActive = btn.dataset.view === state.view;
    btn.classList.toggle("active", isActive);
    if (btn.getAttribute("role") === "tab") {
      btn.setAttribute("aria-selected", String(isActive));
    }
  });
}

/* GSAP Setup */
function initGSAPMotion() {
  if (!hasGSAP()) return;
  if (window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }

  const mm = window.gsap.matchMedia();
  mm.add(
    {
      isDesktop: "(min-width: 1025px)",
      finePointer: "(hover: hover) and (pointer: fine)",
      reduceMotion: "(prefers-reduced-motion: reduce)",
    },
    (ctx) => {
      const { finePointer, reduceMotion } = ctx.conditions;
      state.reduceMotion = reduceMotion;

      if (window.ScrollTrigger && els.readingProgressBar) {
        if (progressTrigger) progressTrigger.kill();
        const tween = window.gsap.to(els.readingProgressBar, {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: document.documentElement,
            start: "top top",
            end: "bottom bottom",
            scrub: reduceMotion ? false : 0.15,
          },
        });
        progressTrigger = tween.scrollTrigger;
      }

      const cleanups = [];
      if (finePointer && !reduceMotion) {
        document.querySelectorAll("[data-spotlight-card]").forEach((card) => {
          const glow = card.querySelector(".spotlight-glow");
          if (!glow) return;
          const xTo = window.gsap.quickTo(glow, "x", { duration: 0.35, ease: "power3.out" });
          const yTo = window.gsap.quickTo(glow, "y", { duration: 0.35, ease: "power3.out" });
          const onMove = (e) => {
            const rect = card.getBoundingClientRect();
            xTo(e.clientX - rect.left);
            yTo(e.clientY - rect.top);
          };
          card.addEventListener("pointermove", onMove);
          cleanups.push(() => card.removeEventListener("pointermove", onMove));
        });
      }

      return () => {
        cleanups.forEach((fn) => fn());
      };
    }
  );
}

function runHeroIntro() {
  const counters = document.querySelectorAll("[data-count-to]");
  if (!hasGSAP() || state.reduceMotion) {
    counters.forEach((el) => {
      el.textContent = el.dataset.countTo;
    });
    return;
  }

  const tl = window.gsap.timeline({ defaults: { ease: "power3.out" } });
  tl.fromTo(
    ".bento-featured, .bento-pulse, .bento-workbuddy",
    { y: 18, autoAlpha: 0 },
    { y: 0, autoAlpha: 1, duration: 0.52, stagger: 0.08, clearProps: "transform,opacity,visibility" }
  );

  counters.forEach((el) => {
    const target = Number(el.dataset.countTo || 0);
    const proxy = { val: 0 };
    window.gsap.to(proxy, {
      val: target,
      duration: 0.85,
      delay: 0.12,
      ease: "power2.out",
      onUpdate: () => {
        el.textContent = String(Math.round(proxy.val));
      },
    });
  });
}

function setupTicker() {
  const items = state.data.spotlight.ticker || [];
  if (!items.length) return;
  const renderList = (list) =>
    list
      .map(
        (item) =>
          `<button type="button" class="ticker-item" data-open-entry="${escapeHtml(item.entryId)}"><span class="ticker-tag">${escapeHtml(item.tag)}</span><span>${escapeHtml(item.text)}</span></button>`
      )
      .join("");

  els.tickerTrack.innerHTML = renderList(items) + renderList(items);

  if (tickerTween) {
    tickerTween.kill();
    tickerTween = null;
  }

  if (hasGSAP() && !state.reduceMotion) {
    tickerTween = window.gsap.to(els.tickerTrack, {
      xPercent: -50,
      duration: 44,
      ease: "none",
      repeat: -1,
    });
    els.tickerTrack.addEventListener("mouseenter", () => tickerTween?.pause());
    els.tickerTrack.addEventListener("mouseleave", () => tickerTween?.resume());
    els.tickerTrack.addEventListener("focusin", () => tickerTween?.pause());
    els.tickerTrack.addEventListener("focusout", () => tickerTween?.resume());
  }
}

function clearViewTriggers() {
  viewTriggers.forEach((t) => t.kill());
  viewTriggers = [];
}

function animateStageCards(selector) {
  clearViewTriggers();
  const nodes = [...els.viewStage.querySelectorAll(selector)];
  if (!nodes.length || !hasGSAP() || state.reduceMotion) return;

  if (window.ScrollTrigger) {
    window.gsap.set(nodes, { y: 16, autoAlpha: 0 });
    const triggers = window.ScrollTrigger.batch(nodes, {
      once: true,
      start: "top 95%",
      batchMax: 6,
      onEnter: (batch) => {
        window.gsap.to(batch, {
          y: 0,
          autoAlpha: 1,
          duration: 0.45,
          stagger: 0.05,
          ease: "power2.out",
          overwrite: "auto",
          clearProps: "transform,opacity,visibility",
        });
      },
    });
    viewTriggers = triggers;
    window.ScrollTrigger.refresh();
  } else {
    window.gsap.fromTo(
      nodes,
      { y: 14, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.42, stagger: 0.04, ease: "power2.out", clearProps: "transform,opacity,visibility" }
    );
  }
}

/* Bento Spotlight */
function renderBentoSpotlight() {
  const { spotlight, entries, meta, newsStream, vault, benchmarks } = state.data;
  const featured = entries.find((e) => e.id === spotlight.featuredEntryId) || entries[0];
  els.bentoKicker.textContent = spotlight.kicker;
  els.bentoHeadline.textContent = featured.title;
  els.bentoSummary.textContent = featured.summary;
  els.bentoReadBtn.dataset.openEntry = featured.id;

  const kpiVals = [entries.length, newsStream.length, vault.length, benchmarks.boards.length];
  document.querySelectorAll("#bento-metrics [data-count-to]").forEach((node, idx) => {
    if (kpiVals[idx] !== undefined) node.dataset.countTo = String(kpiVals[idx]);
  });

  const pulseEntries = (spotlight.pulseIds || [])
    .map((id) => entries.find((e) => e.id === id))
    .filter(Boolean);
  els.bentoPulseList.innerHTML = pulseEntries
    .map(
      (entry) => `
      <li>
        <button type="button" class="pulse-row" data-open-entry="${escapeHtml(entry.id)}">
          <span class="pulse-row-title">${escapeHtml(entry.title)}</span>
          <span class="mono pulse-row-date">${escapeHtml(entry.date.slice(5))}</span>
        </button>
      </li>`
    )
    .join("");

  els.sidebarUpdated.textContent = meta.updatedShort;
  els.freshnessText.textContent = `更新至 ${meta.updatedShort} · 今日 +${meta.todayAdded}`;
}

/* Sidebar Facets */
function getCategoryIcon(name) {
  const icons = {
    grid: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/></svg>',
    spark: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M10 2.5L12.1 7.9L17.5 10L12.1 12.1L10 17.5L7.9 12.1L2.5 10L7.9 7.9L10 2.5Z" stroke-linejoin="round"/></svg>',
    radio: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="10" cy="10" r="2.2"/><path d="M6.4 13.6a5.1 5.1 0 0 1 0-7.2M13.6 6.4a5.1 5.1 0 0 1 0 7.2" stroke-linecap="round"/></svg>',
    code: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M7 6L3 10L7 14M13 6L17 10L13 14M11 4.5L9 15.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    book: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M4.5 4.2C4.5 3.5 5.1 3 5.8 3H15.5V16.8H5.8C5.1 16.8 4.5 16.2 4.5 15.5V4.2Z"/><path d="M4.5 14H15.5"/></svg>',
    gift: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3.2" y="7.5" width="13.6" height="9.3" rx="1.4"/><path d="M2.5 7.5H17.5M10 7.5V16.8M10 7.5C8.5 7.5 6.8 6.4 6.8 5.1C6.8 4.1 7.6 3.4 8.5 3.4C9.5 3.4 10 4.8 10 7.5ZM10 7.5C11.5 7.5 13.2 6.4 13.2 5.1C13.2 4.1 12.4 3.4 11.5 3.4C10.5 3.4 10 4.8 10 7.5Z"/></svg>',
    shield: '<svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M10 2.6L16.2 5.2V9.8C16.2 13.6 13.5 16.4 10 17.6C6.5 16.4 3.8 13.6 3.8 9.8V5.2L10 2.6Z" stroke-linejoin="round"/></svg>',
  };
  return icons[name] || icons.grid;
}

function renderSidebar() {
  const { entries, categories, newsStream, vault } = state.data;
  const needsSidebar = ["archive", "news", "vault"].includes(state.view);
  els.appShell.classList.toggle("no-sidebar", !needsSidebar);
  els.bentoSpotlight.classList.toggle("hidden", state.view !== "archive");
  els.workspaceBar.classList.toggle("hidden", state.view === "matrix" || state.view === "benchmarks");
  els.archiveControls.classList.toggle("hidden", state.view !== "archive");
  els.freshnessPill.classList.toggle("hidden", state.view !== "archive");

  if (!needsSidebar) return;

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
  if (state.scope === "today") {
    list = list.filter((e) => e.isToday);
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
    list.sort((a, b) => b.date.localeCompare(a.date));
  } else if (state.sort === "oldest") {
    list.sort((a, b) => a.date.localeCompare(b.date));
  } else {
    list.sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
      if (Boolean(a.isToday) !== Boolean(b.isToday)) return a.isToday ? -1 : 1;
      if (a.impact !== b.impact) return a.impact === "S" ? -1 : 1;
      return b.date.localeCompare(a.date);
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
        `<button type="button" class="tag-pill ${state.tag === tag ? "active" : ""}" data-filter-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
    )
    .join("");

  els.scopeSegmented.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.scope === state.scope));
  els.impactSegmented.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.impact === state.impact));
  els.freshnessPill.classList.toggle("active", state.scope === "today");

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
  if (state.scope === "today") chips.push({ label: "范围：今日上新", clear: "scope" });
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
    <article class="archive-card ${entry.isPinned ? "is-pinned" : ""}" data-open-entry="${escapeHtml(entry.id)}" tabindex="0">
      <div>
        <div class="card-top">
          <span class="card-source"><span class="source-dot" aria-hidden="true"></span>${escapeHtml(entry.source)}</span>
          <div class="card-top-right">
            <span class="tone-pill ${tone}">${escapeHtml(entry.badge)}</span>
            <button type="button" class="card-bookmark ${saved ? "is-saved" : ""}" data-save-id="${escapeHtml(entry.id)}" data-stop-card aria-label="${saved ? "取消收藏" : "收藏"}">
              <svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5.5 3.2H14.5C15.1 3.2 15.5 3.6 15.5 4.2V16.8L10 13.5L4.5 16.8V4.2C4.5 3.6 4.9 3.2 5.5 3.2Z" stroke-linejoin="round"/></svg>
            </button>
          </div>
        </div>
        <h3 class="card-title" style="margin-top:10px">${escapeHtml(entry.title)}</h3>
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
          <div class="card-quick-links">${quickLinks || "<span>点击展开深读弹窗 →</span>"}</div>
          <div class="card-date-wrap">
            ${entry.isToday ? '<span class="today-tag">今日</span>' : ""}
            <span class="mono">${escapeHtml(entry.date)}</span>
          </div>
        </div>
      </div>
    </article>`;
}

function renderArchiveView(animate = true) {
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
    if (animate) animateStageCards(".archive-card");
  } else if (state.layout === "almanac") {
    els.viewStage.innerHTML = `
      <div class="archive-list">
        ${list
          .map((e) => {
            const saved = state.saved.has(e.id);
            return `
            <div class="almanac-row" data-open-entry="${escapeHtml(e.id)}" tabindex="0">
              <span class="mono" style="font-size:12.5px;color:var(--muted)">${escapeHtml(e.date)}</span>
              <span class="tone-pill tone-${e.badgeTone || "emerald"}">${escapeHtml(e.badge)}</span>
              <div style="min-width:0">
                <div class="almanac-row-title">${escapeHtml(e.title)}</div>
                <div class="almanac-row-sub">${escapeHtml(e.summary)}</div>
              </div>
              <button type="button" class="card-bookmark ${saved ? "is-saved" : ""}" data-save-id="${escapeHtml(e.id)}" data-stop-card aria-label="收藏">
                <svg class="icon-sm" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5.5 3.2H14.5C15.1 3.2 15.5 3.6 15.5 4.2V16.8L10 13.5L4.5 16.8V4.2C4.5 3.6 4.9 3.2 5.5 3.2Z" stroke-linejoin="round"/></svg>
              </button>
            </div>`;
          })
          .join("")}
      </div>`;
    if (animate) animateStageCards(".almanac-row");
  } else {
    const groups = new Map();
    list.forEach((e) => {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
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
    if (animate) animateStageCards(".archive-card");
  }
}

function renderNewsView(animate = true) {
  let list = [...state.data.newsStream];
  if (state.newsTrack !== "all") {
    list = list.filter((n) => n.track === state.newsTrack);
  }
  state.readerList = list.map((n) => state.data.entries.find((e) => e.id === n.entryId)).filter(Boolean);

  els.viewStage.innerHTML = `
    <div class="news-hero-strip">
      <div>
        <h2>AI 时事快报 · 2026 岁末脉搏</h2>
        <p>纯净收录大模型发布、国产算力开源、多模态视听、科研顶会与安全治理动态（无广告混入）；点击任意快讯展开居中深读。</p>
      </div>
      <span class="seal-pill">共 ${list.length} 条行业动态</span>
    </div>
    <div class="news-stream">
      ${list
        .map(
          (n) => `
        <article class="news-item" data-open-entry="${escapeHtml(n.entryId)}" tabindex="0">
          <div class="news-time-col">
            <span class="news-date mono">${escapeHtml(n.date)}</span>
            <span class="news-track">${escapeHtml(n.track)}</span>
          </div>
          <div>
            <h3 class="news-headline">${escapeHtml(n.headline)}</h3>
            <p class="news-brief">${escapeHtml(n.brief)}</p>
          </div>
          <span class="impact-badge impact-${escapeHtml(n.impact)}">${escapeHtml(n.impact)} 级</span>
        </article>`
        )
        .join("")}
    </div>`;
  if (animate) animateStageCards(".news-item");
}

function renderVaultView(animate = true) {
  let list = [...state.data.vault];
  if (state.vaultType !== "all") {
    list = list.filter((v) => v.type === state.vaultType);
  }

  els.viewStage.innerHTML = `
    <div class="vault-grid">
      ${list
        .map(
          (v) => `
        <article class="vault-card">
          <div>
            <div class="vault-head">
              <div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:4px">${escapeHtml(v.typeLabel)}</div>
                <h3 class="vault-title">${escapeHtml(v.name)}</h3>
              </div>
              <span class="tone-pill tone-emerald">${escapeHtml(v.badge)}</span>
            </div>
            <p class="vault-desc" style="margin-top:9px">${escapeHtml(v.desc)}</p>
          </div>
          <div>
            <div class="card-tags" style="margin-bottom:10px">
              ${v.tags.map((t) => `<span class="card-tag">${escapeHtml(t)}</span>`).join("")}
            </div>
            <div class="vault-foot">
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <a class="btn btn-ink" style="height:32px;font-size:12.5px" href="${escapeHtml(v.url)}" target="_blank" rel="noopener noreferrer">直达入口 ↗</a>
                ${
                  v.secondaryUrl
                    ? `<a class="btn btn-ghost" style="height:32px;font-size:12.5px" href="${escapeHtml(v.secondaryUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(v.secondaryLabel || "详情")} ↗</a>`
                    : ""
                }
              </div>
              <button type="button" class="inline-link" data-copy-url="${escapeHtml(v.url)}">复制网址</button>
            </div>
          </div>
        </article>`
        )
        .join("")}
    </div>`;
  if (animate) animateStageCards(".vault-card");
}

function renderMatrixView(animate = true) {
  const { scenarios, models, tools } = state.data.matrix;
  const isModels = state.matrixTab === "models";
  const rows = (isModels ? models : tools).filter(
    (row) => state.matrixScenario === "all" || row.scenarios.includes(state.matrixScenario)
  );

  els.viewStage.innerHTML = `
    <div class="matrix-controls">
      <div class="matrix-tabs" role="tablist">
        <button type="button" class="matrix-tab ${isModels ? "active" : ""}" data-matrix-tab="models">2026.12 国内外旗舰模型</button>
        <button type="button" class="matrix-tab ${!isModels ? "active" : ""}" data-matrix-tab="tools">AI Coding 工具选型</button>
      </div>
      <div class="scenario-chips">
        ${scenarios
          .map(
            (s) =>
              `<button type="button" class="tag-pill ${state.matrixScenario === s.id ? "active" : ""}" data-matrix-scenario="${escapeHtml(s.id)}">${escapeHtml(s.label)}</button>`
          )
          .join("")}
      </div>
    </div>
    <div class="table-wrap">
      ${
        isModels
          ? `<table class="matrix-table">
              <thead><tr><th>模型与精确直达</th><th>架构与规格</th><th>上下文</th><th>开放与接入</th><th>最适用场景</th><th>成本特征</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (m) => `
                  <tr class="matrix-row">
                    <td>
                      <div class="matrix-name">${escapeHtml(m.name)}</div>
                      <div class="matrix-vendor">${escapeHtml(m.vendor)}</div>
                      <div class="matrix-links">
                        ${m.linkUrl ? `<a class="inline-link" href="${escapeHtml(m.linkUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.linkLabel)}</a>` : ""}
                        ${m.altUrl ? `<a class="inline-link" href="${escapeHtml(m.altUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(m.altLabel)}</a>` : ""}
                      </div>
                    </td>
                    <td>${escapeHtml(m.spec)}</td>
                    <td class="mono">${escapeHtml(m.context)}</td>
                    <td><span class="tone-pill tone-cobalt">${escapeHtml(m.license)}</span></td>
                    <td>${escapeHtml(m.bestFor)}</td>
                    <td>${escapeHtml(m.cost)}</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>`
          : `<table class="matrix-table">
              <thead><tr><th>工具</th><th>支持平台</th><th>免费额度与门槛</th><th>核心模型生态</th><th>最佳适用场景</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (t) => `
                  <tr class="matrix-row">
                    <td>
                      <div class="matrix-name">${escapeHtml(t.name)}</div>
                      ${
                        t.ctaUrl
                          ? `<a class="inline-link" style="display:inline-block;margin-top:4px" href="${escapeHtml(t.ctaUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.ctaLabel)}</a>`
                          : ""
                      }
                    </td>
                    <td>${escapeHtml(t.platform)}</td>
                    <td>${escapeHtml(t.freeTier)}</td>
                    <td>${escapeHtml(t.models)}</td>
                    <td>${escapeHtml(t.bestFor)}</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>`
      }
    </div>`;

  if (animate) animateStageCards(".matrix-row");
}

function renderBenchmarksView(animate = true) {
  const { intro, boards, recipes } = state.data.benchmarks;
  els.viewStage.innerHTML = `
    <div class="news-hero-strip">
      <div>
        <h2>权威大模型排行榜与基准导航</h2>
        <p>${escapeHtml(intro)}</p>
      </div>
      <span class="seal-pill">收录 ${boards.length} 大一手榜单</span>
    </div>
    <div class="bench-grid">
      ${boards
        .map(
          (b) => `
        <article class="bench-card">
          <div style="display:flex;flex-direction:column;gap:10px">
            <div class="bench-head">
              <h3 class="bench-title">${escapeHtml(b.name)}</h3>
              <span class="tone-pill tone-${escapeHtml(b.tone || "emerald")}">${escapeHtml(b.scope)}</span>
            </div>
            <p class="bench-what">${escapeHtml(b.what)}</p>
            <div class="bench-standing">${escapeHtml(b.standing)}</div>
            <p class="bench-tip">${escapeHtml(b.tip)}</p>
          </div>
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
  if (animate) animateStageCards(".bench-card, .recipe-panel");
}

function renderActiveView(animate = true) {
  syncViewTabs();
  renderSidebar();
  if (state.view === "archive") renderArchiveView(animate);
  else if (state.view === "news") renderNewsView(animate);
  else if (state.view === "vault") renderVaultView(animate);
  else if (state.view === "matrix") renderMatrixView(animate);
  else if (state.view === "benchmarks") renderBenchmarksView(animate);
}

function switchView(nextView, pushHash = true) {
  if (!VALID_VIEWS.includes(nextView)) return;
  state.view = nextView;
  closePopovers();
  renderActiveView(true);
  if (pushHash) {
    history.replaceState(null, "", `#${nextView}`);
  }
  if (window.scrollY > 180) {
    window.scrollTo({ top: 0, behavior: state.reduceMotion ? "auto" : "smooth" });
  }
}

/* Centered Editorial Reading Modal */
function openReader(entryId) {
  const entry = state.data.entries.find((e) => e.id === entryId);
  if (!entry) return;
  state.readerEntryId = entry.id;
  if (!state.readerList.length || !state.readerList.some((e) => e.id === entry.id)) {
    state.readerList = state.data.entries;
  }

  els.readerSource.textContent = entry.source;
  els.readerBadge.textContent = entry.badge;
  els.readerBadge.className = `tone-pill tone-${entry.badgeTone || "emerald"}`;
  els.readerImpact.textContent = `${entry.impact} 级关注`;
  els.readerBookmarkBtn.classList.toggle("is-saved", state.saved.has(entry.id));

  els.readerTitle.textContent = entry.title;
  els.readerSummary.textContent = entry.summary;

  if (entry.caveat) {
    els.readerCaveat.classList.remove("hidden");
    els.readerCaveatText.textContent = entry.caveat;
  } else {
    els.readerCaveat.classList.add("hidden");
  }

  els.readerDetails.innerHTML = (entry.details || [])
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join("");

  if (entry.copyBox) {
    els.readerCopyBox.classList.remove("hidden");
    els.readerCopyLabel.textContent = entry.copyBox.label;
    els.readerCopyValue.textContent = entry.copyBox.value;
  } else {
    els.readerCopyBox.classList.add("hidden");
  }

  if (entry.links && entry.links.length) {
    els.readerLinksSection.classList.remove("hidden");
    els.readerLinks.innerHTML = entry.links
      .map(
        (l) =>
          `<a class="btn ${l.primary ? "btn-accent" : "btn-ghost"}" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)} ↗</a>`
      )
      .join("");
  } else {
    els.readerLinksSection.classList.add("hidden");
  }

  els.readerTags.innerHTML = (entry.tags || [])
    .map((t) => `<button type="button" class="tag-pill" data-reader-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`)
    .join("");

  els.readerDate.textContent = entry.date;
  els.readerScroll.scrollTop = 0;

  const idx = state.readerList.findIndex((e) => e.id === entry.id);
  els.readerPrevBtn.disabled = idx <= 0;
  els.readerNextBtn.disabled = idx < 0 || idx >= state.readerList.length - 1;

  const wasHidden = els.detailReader.classList.contains("hidden");
  els.detailReader.classList.remove("hidden");
  document.body.classList.add("modal-open");

  if (wasHidden && hasGSAP() && !state.reduceMotion) {
    const isMobileSheet = window.matchMedia("(max-width: 600px)").matches;
    window.gsap.fromTo(els.detailReader, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, overwrite: "auto" });
    if (isMobileSheet) {
      window.gsap.fromTo(
        els.readerModal,
        { yPercent: 100 },
        { yPercent: 0, duration: 0.34, ease: "power3.out", overwrite: "auto", clearProps: "transform" }
      );
    } else {
      window.gsap.fromTo(
        els.readerModal,
        { y: 20, scale: 0.96, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: 0.28, ease: "power3.out", overwrite: "auto", clearProps: "transform,opacity,visibility" }
      );
    }
  }
  els.readerCloseBtn.focus({ preventScroll: true });
}

function closeReader() {
  if (els.detailReader.classList.contains("hidden")) return;
  state.readerEntryId = null;
  document.body.classList.remove("modal-open");
  if (hasGSAP() && !state.reduceMotion) {
    const isMobileSheet = window.matchMedia("(max-width: 600px)").matches;
    window.gsap.to(els.readerModal, isMobileSheet
      ? { yPercent: 100, duration: 0.22, ease: "power2.in", overwrite: "auto" }
      : { y: 12, scale: 0.97, autoAlpha: 0, duration: 0.18, ease: "power2.in", overwrite: "auto" }
    );
    window.gsap.to(els.detailReader, {
      autoAlpha: 0,
      duration: 0.2,
      overwrite: "auto",
      onComplete: () => {
        els.detailReader.classList.add("hidden");
        window.gsap.set([els.detailReader, els.readerModal], { clearProps: "all" });
      },
    });
  } else {
    els.detailReader.classList.add("hidden");
  }
}

function navigateReader(delta) {
  if (!state.readerEntryId || !state.readerList.length) return;
  const idx = state.readerList.findIndex((e) => e.id === state.readerEntryId);
  const next = state.readerList[idx + delta];
  if (next) openReader(next.id);
}

function copyWeChatDigest() {
  const entry = state.data.entries.find((e) => e.id === state.readerEntryId);
  if (!entry) return;
  const lines = [
    `【${entry.badge}】${entry.title}`,
    "",
    entry.summary,
    "",
    ...(entry.details || []).slice(0, 3).map((d) => `• ${d}`),
  ];
  if (entry.links && entry.links.length) {
    lines.push("", `参考入口：${entry.links[0].url}`);
  }
  lines.push(`—— 摘自「AI 智汇图鉴」(${entry.date})`);
  copyText(lines.join("\n"), "已复制群转发摘要");
}

/* Command Palette */
function buildSearchIndex(query) {
  const q = query.trim().toLowerCase();
  const out = [];

  state.data.entries.forEach((e) => {
    const hay = `${e.title} ${e.summary} ${e.tags.join(" ")} ${e.badge} ${e.source}`.toLowerCase();
    if (!q || hay.includes(q)) {
      out.push({ kind: "档案", title: e.title, sub: `${e.date} · ${e.badge}`, action: () => openReader(e.id) });
    }
  });

  state.data.vault.forEach((v) => {
    const hay = `${v.name} ${v.desc} ${v.tags.join(" ")} ${v.typeLabel}`.toLowerCase();
    if (!q || hay.includes(q)) {
      out.push({ kind: "资源库", title: v.name, sub: v.typeLabel, action: () => window.open(v.url, "_blank", "noopener,noreferrer") });
    }
  });

  state.data.benchmarks.boards.forEach((b) => {
    const hay = `${b.name} ${b.scope} ${b.what} ${b.standing}`.toLowerCase();
    if (!q || hay.includes(q)) {
      out.push({ kind: "权威榜单", title: b.name, sub: b.scope, action: () => window.open(b.url, "_blank", "noopener,noreferrer") });
    }
  });

  state.data.matrix.models.forEach((m) => {
    const hay = `${m.name} ${m.vendor} ${m.spec} ${m.bestFor}`.toLowerCase();
    if (q && hay.includes(q)) {
      out.push({
        kind: "模型矩阵",
        title: `${m.name} (${m.vendor})`,
        sub: m.bestFor,
        action: () => {
          state.matrixTab = "models";
          switchView("matrix");
        },
      });
    }
  });

  return out.slice(0, 16);
}

function renderPaletteResults() {
  const q = els.cmdInput.value;
  els.cmdClearBtn.classList.toggle("hidden", !q);
  state.paletteItems = buildSearchIndex(q);
  state.paletteIndex = 0;

  if (!state.paletteItems.length) {
    els.cmdResults.innerHTML = `<div style="padding:26px;text-align:center;color:var(--muted);font-size:13.5px">没有找到与「${escapeHtml(q)}」相关的档案、资源或榜单</div>`;
    return;
  }

  els.cmdResults.innerHTML = state.paletteItems
    .map(
      (item, idx) => `
      <button type="button" class="palette-item ${idx === 0 ? "active" : ""}" data-pal-idx="${idx}">
        <div style="min-width:0">
          <div class="palette-item-title">${escapeHtml(item.title)}</div>
          <div class="palette-item-sub">${escapeHtml(item.sub)}</div>
        </div>
        <span class="palette-item-kind">${escapeHtml(item.kind)}</span>
      </button>`
    )
    .join("");
}

function openPalette() {
  closePopovers();
  els.cmdPalette.classList.remove("hidden");
  document.body.classList.add("modal-open");
  els.cmdInput.value = "";
  renderPaletteResults();
  if (hasGSAP() && !state.reduceMotion) {
    window.gsap.fromTo(els.cmdPalette, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.16, overwrite: "auto" });
    window.gsap.fromTo(
      els.paletteBox,
      { y: -12, scale: 0.97, autoAlpha: 0 },
      { y: 0, scale: 1, autoAlpha: 1, duration: 0.24, ease: "power2.out", overwrite: "auto", clearProps: "transform,opacity,visibility" }
    );
  }
  els.cmdInput.focus();
}

function closePalette() {
  if (els.cmdPalette.classList.contains("hidden")) return;
  els.cmdPalette.classList.add("hidden");
  if (els.detailReader.classList.contains("hidden")) {
    document.body.classList.remove("modal-open");
  }
}

function updatePaletteHighlight(nextIdx) {
  if (!state.paletteItems.length) return;
  state.paletteIndex = (nextIdx + state.paletteItems.length) % state.paletteItems.length;
  els.cmdResults.querySelectorAll(".palette-item").forEach((el, idx) => {
    const active = idx === state.paletteIndex;
    el.classList.toggle("active", active);
    if (active) el.scrollIntoView({ block: "nearest" });
  });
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

/* Global Event Wiring */
function bindEvents() {
  els.brandHome.addEventListener("click", (e) => {
    e.preventDefault();
    state.category = "all";
    state.scope = "all";
    state.impact = "all";
    state.tag = null;
    switchView("archive");
  });

  [els.viewSwitcher, els.mobileViewSwitcher].forEach((nav) => {
    nav.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view]");
      if (btn) switchView(btn.dataset.view);
    });
  });

  els.tickerToNews.addEventListener("click", () => switchView("news"));
  els.pulseOpenNews.addEventListener("click", () => switchView("news"));
  els.wbCopyBtn.addEventListener("click", () =>
    copyText(state.data.meta.workbuddyInviteUrl, "WorkBuddy 专属邀请链接已复制")
  );

  els.themeToggleBtn.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "obsidian" ? "paper" : "obsidian";
    applyTheme(next);
    showToast(next === "obsidian" ? "已切换至黑曜石深色主题" : "已切换至纸墨浅色主题");
  });

  els.navSavedBtn.addEventListener("click", () => {
    state.scope = state.view === "archive" && state.scope === "saved" ? "all" : "saved";
    switchView("archive");
  });

  els.freshnessPill.addEventListener("click", () => {
    state.scope = state.scope === "today" ? "all" : "today";
    renderArchiveView(true);
  });

  els.layoutSwitcher.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-layout]");
    if (!btn) return;
    state.layout = btn.dataset.layout;
    try { localStorage.setItem(STORAGE_KEYS.layout, state.layout); } catch {}
    renderArchiveView(true);
  });

  els.filterToggleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = els.filterPopover.classList.contains("hidden");
    closePopovers();
    els.filterPopover.classList.toggle("hidden", !willOpen);
    els.filterToggleBtn.setAttribute("aria-expanded", String(willOpen));
  });

  els.sortBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = els.sortMenu.classList.contains("hidden");
    closePopovers();
    els.sortMenu.classList.toggle("hidden", !willOpen);
    els.sortBtn.setAttribute("aria-expanded", String(willOpen));
  });

  els.mobileCatBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = els.mobileCatMenu.classList.contains("hidden");
    closePopovers();
    els.mobileCatMenu.classList.toggle("hidden", !willOpen);
    els.mobileCatBtn.setAttribute("aria-expanded", String(willOpen));
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".popover-wrap") && !e.target.closest(".mobile-cat-wrap")) {
      closePopovers();
    }
  });

  els.scopeSegmented.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-scope]");
    if (!btn) return;
    state.scope = btn.dataset.scope;
    renderArchiveView(true);
  });
  els.impactSegmented.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-impact]");
    if (!btn) return;
    state.impact = btn.dataset.impact;
    renderArchiveView(true);
  });
  els.popoverResetBtn.addEventListener("click", () => {
    state.scope = "all";
    state.impact = "all";
    state.tag = null;
    renderArchiveView(true);
  });
  els.sortMenu.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sort]");
    if (!btn) return;
    state.sort = btn.dataset.sort;
    closePopovers();
    renderArchiveView(true);
  });

  [els.sidebarFacets, els.mobileCatMenu].forEach((container) => {
    container.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-facet]");
      if (!btn) return;
      const val = btn.dataset.facet;
      if (state.view === "archive") state.category = val;
      else if (state.view === "news") state.newsTrack = val;
      else if (state.view === "vault") state.vaultType = val;
      closePopovers();
      renderActiveView(true);
    });
  });

  document.addEventListener("click", (e) => {
    const saveBtn = e.target.closest("[data-save-id]");
    if (saveBtn) {
      e.stopPropagation();
      toggleSave(saveBtn.dataset.saveId);
      return;
    }

    const filterTag = e.target.closest("[data-filter-tag]");
    if (filterTag) {
      e.stopPropagation();
      const t = filterTag.dataset.filterTag;
      state.tag = state.tag === t ? null : t;
      if (state.view !== "archive") switchView("archive");
      else renderArchiveView(true);
      return;
    }

    const readerTag = e.target.closest("[data-reader-tag]");
    if (readerTag) {
      state.tag = readerTag.dataset.readerTag;
      closeReader();
      switchView("archive");
      return;
    }

    const clearChip = e.target.closest("[data-clear-chip]");
    if (clearChip) {
      const type = clearChip.dataset.clearChip;
      if (type === "all") {
        state.category = "all";
        state.scope = "all";
        state.impact = "all";
        state.tag = null;
      } else if (type === "scope") state.scope = "all";
      else if (type === "impact") state.impact = "all";
      else if (type === "tag") state.tag = null;
      renderSidebar();
      renderArchiveView(true);
      return;
    }

    const copyUrlBtn = e.target.closest("[data-copy-url]");
    if (copyUrlBtn) {
      copyText(copyUrlBtn.dataset.copyUrl, "链接已复制");
      return;
    }

    const mTab = e.target.closest("[data-matrix-tab]");
    if (mTab) {
      state.matrixTab = mTab.dataset.matrixTab;
      renderMatrixView(true);
      return;
    }
    const mScen = e.target.closest("[data-matrix-scenario]");
    if (mScen) {
      state.matrixScenario = mScen.dataset.matrixScenario;
      renderMatrixView(true);
      return;
    }

    if (e.target.closest("[data-stop-card]")) return;

    const openEl = e.target.closest("[data-open-entry]");
    if (openEl) {
      openReader(openEl.dataset.openEntry);
    }
  });

  els.viewStage.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const card = e.target.closest("[data-open-entry]");
      if (card) {
        e.preventDefault();
        openReader(card.dataset.openEntry);
      }
    }
  });

  // Centered Reader Modal controls
  els.readerCloseBtn.addEventListener("click", closeReader);
  els.detailReader.addEventListener("click", (e) => {
    if (e.target === els.detailReader) closeReader();
  });
  els.readerBookmarkBtn.addEventListener("click", () => {
    if (state.readerEntryId) toggleSave(state.readerEntryId);
  });
  els.readerCopyBtn.addEventListener("click", () => copyText(els.readerCopyValue.textContent, "已复制命令/链接"));
  els.readerPrevBtn.addEventListener("click", () => navigateReader(-1));
  els.readerNextBtn.addEventListener("click", () => navigateReader(1));
  els.readerShareBtn.addEventListener("click", copyWeChatDigest);

  // Command Palette controls
  els.cmdTriggerBtn.addEventListener("click", openPalette);
  els.cmdCloseBtn.addEventListener("click", closePalette);
  els.cmdClearBtn.addEventListener("click", () => {
    els.cmdInput.value = "";
    renderPaletteResults();
    els.cmdInput.focus();
  });
  els.cmdPalette.addEventListener("click", (e) => {
    if (e.target === els.cmdPalette) closePalette();
  });
  els.cmdInput.addEventListener("input", renderPaletteResults);
  els.cmdResults.addEventListener("click", (e) => {
    const itemEl = e.target.closest("[data-pal-idx]");
    if (!itemEl) return;
    const item = state.paletteItems[Number(itemEl.dataset.palIdx)];
    closePalette();
    item?.action();
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (els.cmdPalette.classList.contains("hidden")) openPalette();
      else closePalette();
      return;
    }

    if (!els.cmdPalette.classList.contains("hidden")) {
      if (e.key === "Escape") {
        e.preventDefault();
        closePalette();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        updatePaletteHighlight(state.paletteIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updatePaletteHighlight(state.paletteIndex - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = state.paletteItems[state.paletteIndex];
        closePalette();
        item?.action();
      }
      return;
    }

    if (!els.detailReader.classList.contains("hidden")) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeReader();
      } else if (e.key === "ArrowLeft") {
        navigateReader(-1);
      } else if (e.key === "ArrowRight") {
        navigateReader(1);
      }
    }
  });
}

function applyInitialHash() {
  const hash = location.hash.replace(/^#/, "");
  if (VALID_VIEWS.includes(hash)) {
    state.view = hash;
  } else if (hash.startsWith("entry/")) {
    const id = hash.slice(6);
    setTimeout(() => openReader(id), 120);
  }
}

async function init() {
  initPreferences();
  buildMobileNav();
  bindEvents();

  try {
    const res = await fetch("./data/almanac.json?v=20261207c", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
  } catch (err) {
    els.viewStage.innerHTML = `<div class="empty-state"><p>加载数据文件失败（${escapeHtml(err.message)}），请通过 HTTP 服务或 GitHub Pages 访问。</p></div>`;
    return;
  }

  applyInitialHash();
  renderBentoSpotlight();
  setupTicker();
  initGSAPMotion();
  renderActiveView(true);
  runHeroIntro();
}

document.addEventListener("DOMContentLoaded", init);
