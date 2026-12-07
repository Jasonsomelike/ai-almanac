import { readFile } from "node:fs/promises";

const errors = [];
const warnings = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const value = (item) => typeof item === "string" && item.trim().length > 0;
const sourceTypes = new Set(["官方发布", "独立评测", "实测整理", "编辑判断"]);
const version = "20261207d";
const day = 86_400_000;
const today = new Date();
const cutoff = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
const urls = new Set();

function date(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || "")) return NaN;
  const ms = Date.parse(text);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === text ? ms : NaN;
}

function required(item, fields, path) {
  for (const field of fields) check(value(item?.[field]), `${path}.${field} 不能为空`);
}

function collection(items, path, checkItem) {
  check(Array.isArray(items) && items.length > 0, `${path} 必须是非空数组`);
  if (!Array.isArray(items)) return;
  const ids = new Set();
  for (const [index,item] of items.entries()) {
    const location = `${path}[${index}]`;
    check(item && typeof item === "object" && !Array.isArray(item), `${location} 必须是对象`);
    if (!item || typeof item !== "object") continue;
    required(item, ["id"], location);
    check(!ids.has(item.id), `${location} 重复 ID ${item.id}`);
    ids.add(item.id);
    checkItem?.(item, location);
  }
}

function evidence(item, path) {
  check(Number.isFinite(date(item.eventDate)), `${path}.eventDate 日期无效`);
  check(Number.isFinite(date(item.verifiedAt)), `${path}.verifiedAt 日期无效`);
  check(date(item.verifiedAt) >= date(item.eventDate), `${path} 核验日期早于事件日期`);
  check(sourceTypes.has(item.sourceType), `${path}.sourceType 来源分类无效`);
}

function externalUrl(text) {
  try {
    const url = new URL(text);
    return ["http:", "https:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function inspect(item, path = "almanac") {
  if (!item || typeof item !== "object") return;
  check(!Object.hasOwn(item, "isToday"), `${path} 保留了 isToday`);
  if (Object.hasOwn(item,"expiresAt")) {
    const remaining = (date(item.expiresAt) - cutoff) / day;
    check(Number.isFinite(remaining), `${path}.expiresAt 日期无效`);
    if (remaining < 0) errors.push(`${path} 已过期（${item.expiresAt}）`);
    else if (remaining <= 14) warnings.push(`${path} 将在 ${remaining} 天内到期（${item.expiresAt}）`);
  }
  if (item.isAffiliate) required(item,["disclosure"],path);
  for (const [key,child] of Object.entries(item)) {
    const childPath = `${path}.${key}`;
    if (typeof child === "string") {
      const urlField = /url$/i.test(key);
      if (key === "inviteCode" || /[?&]inviteCode=/i.test(child)) {
        check(item.isAffiliate === true && value(item.disclosure), `${childPath} 邀请链接缺少利益说明`);
      }
      if (urlField) check(Boolean(externalUrl(child)), `${childPath} 必须是外部 HTTP(S) 地址`);
      for (const match of child.matchAll(/https?:\/\/[^\s<>"'\u3000-\u303f\uff00-\uffef]+/g)) {
        const url = externalUrl(match[0]);
        if (url) urls.add(url.href);
      }
    } else {
      inspect(child,childPath);
    }
  }
}

function validate(data, html, app) {
  required(data.meta,["title","subtitle","updatedDate"],"meta");
  check(Number.isFinite(date(data.meta?.updatedDate)), "meta.updatedDate 日期无效");
  collection(data.categories,"categories",(category,p)=>required(category,["label","icon"],p));
  const categoryIds = new Set(data.categories?.map((entry) => entry.id));
  const entryIds = new Set(data.entries?.map((entry) => entry.id));
  collection(data.entries,"entries",(entry,p) => {
    required(entry,["title","category","summary","badge","badgeTone","impact"],p);
    evidence(entry,p);
    check(categoryIds.has(entry.category),`${p} 引用了不存在的分类`);
    check(Array.isArray(entry.tags) && entry.tags.every(value),`${p}.tags 必须为关键词数组`);
    check(Array.isArray(entry.tags) && new Set(entry.tags).size === entry.tags.length,`${p}.tags 含有重复标签`);
    check(Array.isArray(entry.details) && entry.details.length && entry.details.every(value),`${p}.details 缺少要点`);
    check(Array.isArray(entry.links) && entry.links.length && entry.links.every((link) => value(link.label) && externalUrl(link.url)),`${p}.links 缺少可用来源`);
  });
  collection(data.newsStream,"newsStream",(item,p) => {
    required(item,["track","headline","brief","entryId","sourceLabel","sourceUrl"],p);
    evidence(item,p);
    check(entryIds.has(item.entryId),`${p}.entryId 引用了不存在的档案 ${item.entryId}`);
  });
  for (const group of ["ticker","week"]) {
    const items = data.spotlight?.[group];
    check(Array.isArray(items) && items.length && items.every((item) => entryIds.has(item.entryId) && value(item.text)),`spotlight.${group} 缺少内容或档案引用无效`);
    check(Array.isArray(items) && new Set(items.map((item) => item.entryId)).size === items.length,`spotlight.${group} 中有重复项`);
  }
  check(data.spotlight?.week?.length === 3,"spotlight.week 必须有 3 条");
  collection(data.vault,"vault",(item,p)=>required(item,["name","type","desc","url"],p));
  collection(data.matrix?.scenarios,"matrix.scenarios",(item,p)=>required(item,["label"],p));
  for (const [group, fields] of Object.entries({
    domesticApis:["representativeModel","signupBarrier","freeTier","officialUrl"],
    models:["linkUrl","bestFor"],tools:["availability","signupBarrier","freeTier","officialUrl"],
  })) {
    collection(data.matrix?.[group],`matrix.${group}`,(item,p) => {
      required(item,["name","pricing","currency","verifiedAt","notFor","pricingUrl",...fields],p);
      check(Number.isFinite(date(item.verifiedAt)),`${p}.verifiedAt 日期无效`);
      check(["CNY","USD"].includes(item.currency),`${p}.currency 无效`);
    });
  }
  collection(data.benchmarks?.boards,"benchmarks.boards",(item,p)=>required(item,["name","scope","what","tip","url","blindspot"],p));
  check(data.benchmarks?.recipes?.length > 0,"benchmarks.recipes 缺少速查表");
  inspect(data);
  check(!html.includes("加载中…"),"静态首屏仍含有加载占位词");
  for (const [source, asset] of [[html,"styles.css"],[html,"app.js"],[app,"data/almanac.json"]]) {
    const mentions = [...source.matchAll(new RegExp(asset.replaceAll(".","\\.")+"\\?v=([\\w.-]+)","g"))];
    check(mentions.length === 1 && mentions[0][1] === version,`${asset} 必须使用 ?v=${version}`);
  }
  const counts = {
    entries:data.entries?.length,newsStream:data.newsStream?.length,vault:data.vault?.length,
    domesticApis:data.matrix?.domesticApis?.length,boards:data.benchmarks?.boards?.length,
  };
  for (const [key,total] of Object.entries(counts)) {
    const match = html.match(new RegExp(`data-stat="${key}">\\s*(\\d+)\\s*<`));
    check(match && Number(match[1]) === total,`静态首屏统计 ${key} 应为 ${total}`);
  }
  return counts;
}

async function requestStatus(url,method) {
  const response = await fetch(url,{
    method,redirect:"follow",signal:AbortSignal.timeout(9000),
    headers:{"user-agent":"Mozilla/5.0 (compatible; AI-Almanac-LinkCheck/3.0)","accept":"text/html,application/json;q=0.9,*/*;q=0.5"},
  });
  await response.body?.cancel().catch(()=>{});
  return response.status;
}

async function linkStatus(url) {
  try {
    const status = await requestStatus(url,"HEAD");
    if (status >= 200 && status < 300) return {url,status,method:"HEAD"};
  } catch {
    // Some sites only respond to normal GET requests.
  }
  try {
    return {url,status:await requestStatus(url,"GET"),method:"GET"};
  } catch (error) {
    const reason = error.cause?.code || error.name;
    return {url,status:reason,method:"GET"};
  }
}

async function verifyLinks() {
  const pending = [...urls].sort();
  const results = [];
  await Promise.all(Array.from({length:Math.min(10,pending.length)},async () => {
    while (pending.length) results.push(await linkStatus(pending.shift()));
  }));
  const tally = new Map();
  for (const item of results.sort((a,b) => a.url.localeCompare(b.url))) {
    const label = String(item.status);
    tally.set(label,(tally.get(label) || 0)+1);
    if ([404,410].includes(item.status)) errors.push(`死链 ${label} ${item.method} ${item.url}`);
    else if (!(item.status >= 200 && item.status < 300)) {
      const detail = item.status === 403 ? "站点拒绝自动请求" : item.status === 429 ? "站点请求限流" : typeof item.status === "string" ? "网络错误或超时" : "需要登录或站点暂时不可用";
      warnings.push(`${detail}（${label} ${item.method}） ${item.url}`);
    }
  }
  console.log(`外链 ${results.length} 条 · ${[...tally].sort().map(([status,count]) => `${status} × ${count}`).join(" · ")}`);
}

try {
  if (process.argv.slice(2).some((arg) => arg !== "--check-links")) throw new Error("用法：node scripts/verify-almanac.mjs [--check-links]");
  const [raw, html, app] = await Promise.all(["data/almanac.json","index.html","app.js"]
    .map((file) => readFile(new URL(`../${file}`,import.meta.url),"utf8")));
  const counts = validate(JSON.parse(raw),html,app);
  if (!errors.length) console.log(`PASS 数据与静态首屏 · ${Object.entries(counts).map(([key,total])=>`${key} ${total}`).join(" · ")} · v${version}`);
  if (process.argv.includes("--check-links") && !errors.length) await verifyLinks();
} catch (error) {
  errors.push(error.message);
}
for (const warning of warnings) console.warn(`WARN ${warning}`);
for (const error of errors) console.error(`FAIL ${error}`);
if (errors.length) process.exitCode = 1;
else if (process.argv.includes("--check-links")) console.log("PASS 外链中未发现 404 / 410");
