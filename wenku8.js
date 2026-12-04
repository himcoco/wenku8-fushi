var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/wenku8.ts
var wenku8_exports = {};
__export(wenku8_exports, {
  default: () => wenku8_default
});
module.exports = __toCommonJS(wenku8_exports);
var import_fetch = require("@libs/fetch");
var import_filterInputs = require("@libs/filterInputs");
var import_cheerio = require("cheerio");
var import_novelStatus = require("@libs/novelStatus");
var import_storage = require("@libs/storage");
var import_urlencode = require("urlencode");
var DEFAULT_HOST = "https://www.wenku8.net";
var FALLBACK_HOSTS = [
  "https://www.wenku8.net",
  "https://www.wenku8.cc",
  "https://www.wenku8.com"
];
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
var INDEX_KEY = "catalogueIndex";
var INDEX_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
var Wenku8Plugin = class {
  constructor() {
    __publicField(this, "id", "wenku8");
    __publicField(this, "name", "\u8F7B\u5C0F\u8BF4\u6587\u5E93 Wenku8");
    __publicField(this, "icon", "src/zh/wenku8/icon.png");
    __publicField(this, "site", DEFAULT_HOST);
    __publicField(this, "version", "2.0.3");
    __publicField(this, "imageRequestInit", {
      headers: {
        Referer: DEFAULT_HOST + "/"
      }
    });
    __publicField(this, "webStorageUtilized", true);
    __publicField(this, "pluginSettings", {
      host: {
        value: DEFAULT_HOST,
        label: "\u4E3B\u57DF\u540D\uFF08www.wenku8.net / .cc / .com\uFF1B\u5931\u8D25\u4F1A\u81EA\u52A8\u5C1D\u8BD5\u5176\u5B83\uFF09",
        type: "Text"
      },
      cookie: {
        value: "",
        label: "Cookie\uFF08\u53EF\u9009\uFF1B\u4E5F\u53EF\u7528\u6765\u6E90\u83DC\u5355\u91CC\u7684\u300C\u767B\u5F55\u300D\u4FDD\u5B58\u4F1A\u8BDD\uFF09",
        type: "Text"
      },
      delayMs: {
        value: "3000",
        label: "\u8BF7\u6C42\u95F4\u9694\u6BEB\u79D2\uFF08\u7AD9\u70B9\u9650\u6D41\u4E25\u683C\uFF0C\u5EFA\u8BAE \u2265 3000\uFF09",
        type: "Text"
      },
      indexPages: {
        value: "12",
        label: "\u79BB\u7EBF\u76EE\u5F55\u7D22\u5F15\u9875\u6570\uFF08\u641C\u7D22\u515C\u5E95\u7528\uFF1B0 \u8868\u793A\u7981\u7528\uFF0C\u6BCF\u9875\u7EA6 20 \u672C\uFF09",
        type: "Text"
      }
    });
    __publicField(this, "filters", {
      sort: {
        label: "\u6392\u5E8F",
        options: [
          { label: "\u70ED\u95E8", value: "allvisit" },
          { label: "\u66F4\u65B0", value: "lastupdate" },
          { label: "\u65B0\u4E66", value: "postdate" },
          { label: "\u52A8\u753B\u5316", value: "anime" },
          { label: "\u5168\u672C", value: "full" }
        ],
        type: import_filterInputs.FilterTypes.Picker,
        value: "allvisit"
      }
    });
    /** Last request timestamp, used to serialize requests. */
    __publicField(this, "lastFetch", 0);
    /** Hosts confirmed to work during this app session. */
    __publicField(this, "goodHost");
    // ----------------------------------------------------------- plugin methods
    __publicField(this, "resolveUrl", (path, _isNovel) => this.absolute(path, this.host));
  }
  // ---------------------------------------------------------------- settings
  get configuredHost() {
    const raw = import_storage.storage.get("host") || DEFAULT_HOST;
    const host = raw.trim().replace(/\/+$/, "");
    return /^https?:\/\//i.test(host) ? host : `https://${host}`;
  }
  get cookie() {
    return import_storage.storage.get("cookie") || "";
  }
  get delayMs() {
    const raw = Number(import_storage.storage.get("delayMs"));
    return Number.isFinite(raw) && raw >= 0 ? raw : 3e3;
  }
  get indexPages() {
    const raw = Number(import_storage.storage.get("indexPages"));
    if (!Number.isFinite(raw)) return 12;
    return Math.max(0, Math.min(200, Math.floor(raw)));
  }
  /** A host that already worked goes first, then configured, then fallbacks. */
  hostCandidates() {
    const list = [
      ...this.goodHost ? [this.goodHost] : [],
      this.configuredHost,
      ...FALLBACK_HOSTS
    ];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const h of list) {
      const normalized = h.replace(/\/+$/, "");
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      out.push(normalized);
    }
    return out;
  }
  get host() {
    return this.goodHost || this.configuredHost;
  }
  // ------------------------------------------------------------- fetch layer
  async waitSlot() {
    const wait = this.delayMs - (Date.now() - this.lastFetch);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.lastFetch = Date.now();
  }
  headers(host, referer) {
    const base = {
      "User-Agent": UA,
      Referer: referer || host + "/",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9"
    };
    const cookie = this.cookie;
    if (cookie) base.Cookie = cookie;
    return base;
  }
  /**
   * One raw request. Uses fetchText with GBK decoding (the documented way to
   * handle this site) so no TextDecoder is required at runtime. When it comes
   * back empty we probe the status once to tell 403/429 apart from an empty body.
   */
  async rawFetch(url, referer) {
    await this.waitSlot();
    const init = { headers: this.headers(this.hostFromUrl(url), referer) };
    let html = "";
    try {
      html = await (0, import_fetch.fetchText)(url, init, "gbk");
    } catch {
      html = "";
    }
    if (html) return { html, status: 200, url };
    await this.waitSlot();
    try {
      const res = await (0, import_fetch.fetchApi)(url, init);
      return { html: "", status: res.status, url };
    } catch {
      return { html: "", status: 0, url };
    }
  }
  hostFromUrl(url) {
    const m = /^(https?:\/\/[^/]+)/i.exec(url);
    return m ? m[1] : this.host;
  }
  /** Looks like a Cloudflare / anti-bot interstitial rather than real content. */
  isChallenge(html, status) {
    if (!html) return status === 403 || status === 503;
    const head = html.slice(0, 4e3).toLowerCase();
    return head.includes("just a moment") || head.includes("cf-browser-verification") || head.includes("cloudflare") || head.includes("attention required") || head.includes("enable javascript and cookies");
  }
  /**
   * A bare nginx 403 means the host refuses this endpoint outright; no amount
   * of session work will help, so move on to the next mirror immediately.
   */
  isHardBlock(html, status) {
    const head = html.slice(0, 600).toLowerCase();
    if (head.includes("<title>403 forbidden</title>")) return true;
    if (status !== 403) return false;
    if (head.includes("just a moment") || head.includes("cloudflare")) return false;
    return head.includes("nginx") || html.length < 800;
  }
  /** Visit the site root and login page so the cookie jar receives a session. */
  async initSession(host) {
    try {
      await this.rawFetch(`${host}/`, `${host}/`);
      await this.rawFetch(`${host}/login.php`, `${host}/login.php`);
    } catch {
    }
  }
  /** Last-resort: render the URL in a real browser session. */
  async viaWebview(url) {
    if (typeof import_fetch.fetchViaWebview !== "function") return "";
    try {
      const result = await (0, import_fetch.fetchViaWebview)(url, { timeoutMs: 2e4, settleMs: 800 });
      return (result == null ? void 0 : result.ok) ? result.html || "" : "";
    } catch {
      return "";
    }
  }
  /**
   * Fetch a page with the full recovery ladder:
   * native -> session init + one retry -> WebView -> next mirror.
   */
  async fetchPage(pathOrUrl, refererPath = "/") {
    const isAbsolute = /^https?:\/\//i.test(pathOrUrl);
    let lastStatus = 0;
    let webviewTried = false;
    for (const host of this.hostCandidates()) {
      const url = isAbsolute ? pathOrUrl.replace(/^https?:\/\/[^/]+/i, host) : host + pathOrUrl;
      const referer = host + refererPath;
      let attempt = await this.rawFetch(url, referer);
      lastStatus = attempt.status;
      if (this.isHardBlock(attempt.html, attempt.status)) continue;
      if (this.isChallenge(attempt.html, attempt.status)) {
        await this.initSession(host);
        attempt = await this.rawFetch(url, referer);
        lastStatus = attempt.status;
      }
      if (attempt.html && !this.isChallenge(attempt.html, attempt.status)) {
        this.goodHost = host;
        return attempt.html;
      }
      if (!webviewTried) {
        webviewTried = true;
        const rendered = await this.viaWebview(url);
        if (rendered && !this.isChallenge(rendered, 200)) {
          const looksLikeSite = rendered.includes("/book/") || rendered.includes("wenku8");
          if (looksLikeSite) {
            this.goodHost = host;
            return rendered;
          }
        }
      }
    }
    if (lastStatus === 429) {
      throw Error("\u6587\u5E938\u6682\u65F6\u9650\u5236\u4E86\u8BF7\u6C42\uFF08HTTP 429\uFF09\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\uFF0C\u6216\u628A\u300C\u8BF7\u6C42\u95F4\u9694\u6BEB\u79D2\u300D\u8C03\u5927\u3002");
    }
    return "";
  }
  // ----------------------------------------------------------------- helpers
  absolute(pathOrUrl, base) {
    if (!pathOrUrl) return "";
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    if (pathOrUrl.startsWith("//")) return "https:" + pathOrUrl;
    if (pathOrUrl.startsWith("/")) return this.host + pathOrUrl;
    try {
      return new URL(pathOrUrl, base).toString();
    } catch {
      return pathOrUrl;
    }
  }
  https(url) {
    if (!url) return void 0;
    return url.replace(/^http:\/\//, "https://");
  }
  // ------------------------------------------------------------ list parsing
  /**
   * Parse the book cards used by toplist / articlelist / search pages.
   *
   * Primary structure (matches LiteTale's production parser):
   *   table.grid > tbody > tr > td > div  ... inside: div > a > img (a[title], a[href])
   * Older/alternate layouts are kept as fallbacks so a redesign degrades softly.
   */
  parseCards(html, base) {
    if (!html) return [];
    const $ = (0, import_cheerio.load)(html);
    const novels = [];
    const push = (href, title, cover) => {
      if (!href || !title) return;
      const name = title.trim();
      if (!name || !/\/book\/\d+\.htm/.test(href)) return;
      novels.push({
        name,
        path: this.absolute(href, base),
        cover: this.https(cover)
      });
    };
    if (this.looksLikeDetailPage($)) {
      const title = $("#content table").eq(0).find("span b").first().text().trim() || $("h1").first().text().trim();
      const cover = $("#content img").first().attr("src");
      const whole = $.html() || "";
      const idMatch = whole.match(/addbookcase\.php\?bid=(\d+)/) || whole.match(/[?&]bid=(\d+)/) || whole.match(/\/book\/(\d+)\.htm/);
      if (title && idMatch) {
        novels.push({ name: title, path: `/book/${idMatch[1]}.htm`, cover: this.https(cover) });
      }
      return novels;
    }
    $("table.grid tr td > div").each((_, block) => {
      const b = $(block);
      b.find("div > a > img").each((__, imgEl) => {
        const img = $(imgEl);
        const a = img.parent();
        push(a.attr("href"), a.attr("title") || img.attr("alt") || a.text(), img.attr("src"));
      });
    });
    if (!novels.length) {
      $('#content div[style*="width:373px"]').each((_, el) => {
        const item = $(el);
        const linkEl = item.find("div a").first();
        push(
          linkEl.attr("href"),
          linkEl.attr("title") || linkEl.text(),
          item.find("img").first().attr("src")
        );
      });
    }
    if (!novels.length) {
      $('#content a[href*="/book/"][href$=".htm"]').each((_, el) => {
        const link = $(el);
        push(link.attr("href"), link.attr("title") || link.text(), link.find("img").first().attr("src"));
      });
    }
    const seen = /* @__PURE__ */ new Set();
    return novels.filter((n) => {
      if (seen.has(n.path)) return false;
      seen.add(n.path);
      return true;
    });
  }
  looksLikeDetailPage($) {
    const text = $("#content").text();
    return text.includes("\u5C0F\u8BF4\u4F5C\u8005") || text.includes("\u6587\u7AE0\u72B6\u6001") || text.includes("\u5185\u5BB9\u7B80\u4ECB");
  }
  /** Parse a list page into index entries (adds author, which cards lack). */
  parseIndexEntries(html, base) {
    if (!html) return [];
    const $ = (0, import_cheerio.load)(html);
    const out = [];
    $("table.grid tr td > div").each((_, block) => {
      const text = $(block).text();
      const authorMatch = text.match(/作者[：:]\s*([^\s|/]+)/);
      const author = authorMatch ? authorMatch[1].trim() : "";
      $(block).find("div > a > img").each((__, imgEl) => {
        const img = $(imgEl);
        const a = img.parent();
        const href = a.attr("href");
        const title = a.attr("title") || img.attr("alt") || a.text();
        if (!href || !title || !/\/book\/\d+\.htm/.test(href)) return;
        out.push({
          n: title.trim(),
          a: author,
          p: this.absolute(href, base),
          c: this.https(img.attr("src"))
        });
      });
    });
    if (!out.length) {
      for (const novel of this.parseCards(html, base)) {
        out.push({ n: novel.name, a: "", p: novel.path, c: novel.cover });
      }
    }
    return out;
  }
  // ------------------------------------------------------------ search index
  loadCachedIndex() {
    var _a;
    try {
      const raw = import_storage.storage.get(INDEX_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!((_a = parsed == null ? void 0 : parsed.entries) == null ? void 0 : _a.length)) return null;
      if (Date.now() - parsed.at > INDEX_TTL_MS) return null;
      return parsed;
    } catch {
      return null;
    }
  }
  saveIndex(entries) {
    try {
      import_storage.storage.set(
        INDEX_KEY,
        JSON.stringify({ at: Date.now(), entries }),
        new Date(Date.now() + INDEX_TTL_MS)
      );
    } catch {
    }
  }
  /** Build/refresh the offline catalogue index from articlelist pages. */
  async buildIndex() {
    const pages = this.indexPages;
    if (!pages) return [];
    const startedAt = Date.now();
    const deadline = startedAt + 60 * 1e3;
    const collected = [];
    for (let page = 1; page <= pages; page++) {
      if (Date.now() > deadline) break;
      const html = await this.fetchPage(
        `/modules/article/articlelist.php?fullflag=1&page=${page}&charset=gbk`,
        "/"
      );
      if (!html) break;
      const entries = this.parseIndexEntries(html, this.host);
      if (!entries.length) break;
      collected.push(...entries);
    }
    if (!collected.length) return [];
    const seen = /* @__PURE__ */ new Set();
    const unique = collected.filter((e) => {
      if (seen.has(e.p)) return false;
      seen.add(e.p);
      return true;
    });
    this.saveIndex(unique);
    return unique;
  }
  /**
   * URLs to try for one list page, in order.
   *
   * The site's ranking pages (toplist.php?sort=…) are public links, but some of
   * them answer with an empty grid for anonymous sessions. The plain article
   * list is always public, so it is used as a second candidate: a filter tap
   * must never leave the shelf blank. Which endpoint actually answered is
   * reflected by the content, and failures are reported instead of swallowed.
   */
  listCandidates(sort, pageNo) {
    const all = `/modules/article/articlelist.php?fullflag=0&page=${pageNo}&charset=gbk`;
    if (sort === "full") {
      return [
        `/modules/article/articlelist.php?fullflag=1&page=${pageNo}&charset=gbk`,
        all
      ];
    }
    return [`/modules/article/toplist.php?sort=${sort}&page=${pageNo}&charset=gbk`, all];
  }
  async popularNovels(pageNo, options) {
    var _a, _b, _c;
    const sort = ((_b = (_a = options == null ? void 0 : options.filters) == null ? void 0 : _a.sort) == null ? void 0 : _b.value) || "allvisit";
    const effective = (options == null ? void 0 : options.showLatestNovels) ? "lastupdate" : sort;
    const cacheKey = `list:${effective}:${pageNo}`;
    const cached = import_storage.storage.get(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (((_c = parsed == null ? void 0 : parsed.items) == null ? void 0 : _c.length) && Date.now() - parsed.at < 10 * 60 * 1e3) {
          return parsed.items;
        }
      } catch {
      }
    }
    let items = [];
    let lastError = null;
    for (const path of this.listCandidates(effective, pageNo)) {
      try {
        const html = await this.fetchPage(path, "/");
        if (!html) continue;
        items = this.parseCards(html, this.host + path);
        if (items.length) break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!items.length && lastError) throw lastError;
    if (items.length) {
      try {
        import_storage.storage.set(
          cacheKey,
          JSON.stringify({ at: Date.now(), items }),
          new Date(Date.now() + 10 * 60 * 1e3)
        );
      } catch {
      }
    }
    return items;
  }
  async parseNovel(novelPath) {
    const detailUrl = this.absolute(novelPath, this.host);
    const html = await this.fetchPage(detailUrl, "/");
    if (!html) throw Error("\u65E0\u6CD5\u83B7\u53D6\u5C0F\u8BF4\u8BE6\u60C5\uFF1A\u7AD9\u70B9\u8981\u6C42\u9A8C\u8BC1\u6216\u767B\u5F55\uFF0C\u8BF7\u5728\u6765\u6E90\u83DC\u5355\u70B9\u300C\u767B\u5F55\u300D\u540E\u518D\u8BD5\u3002");
    const $ = (0, import_cheerio.load)(html);
    const content = $("#content");
    const novel = {
      path: novelPath,
      name: content.find("table").eq(0).find("span").eq(0).find("b").first().text().trim() || "Untitled"
    };
    novel.cover = this.https(content.find("img").first().attr("src"));
    const rows = content.find("table").eq(0).find("tr");
    rows.each((_, row) => {
      $(row).find("td").each((__, cell) => {
        const text = $(cell).text().trim();
        if (text.startsWith("\u5C0F\u8BF4\u4F5C\u8005\uFF1A")) novel.author = text.slice(5).trim();
        else if (text.startsWith("\u4F5C\u8005\uFF1A")) novel.author = text.slice(3).trim();
        if (text.startsWith("\u6587\u7AE0\u72B6\u6001\uFF1A")) {
          const status = text.slice(5).trim();
          novel.status = status.includes("\u5B8C\u7ED3") || status.includes("\u5B8C\u672C") ? import_novelStatus.NovelStatus.Completed : status.includes("\u8FDE\u8F7D") ? import_novelStatus.NovelStatus.Ongoing : import_novelStatus.NovelStatus.Unknown;
        }
      });
    });
    const tags = content.find("span.hottext").filter((_, el) => $(el).text().includes("\u4F5C\u54C1Tags")).first().text().replace("\u4F5C\u54C1Tags\uFF1A", "").trim();
    if (tags) novel.genres = tags.split(/\s+/).join(", ");
    const summaryLabel = content.find("span.hottext").filter((_, el) => $(el).text().includes("\u5185\u5BB9\u7B80\u4ECB")).first();
    if (summaryLabel.length) {
      novel.summary = summaryLabel.nextAll("span").first().html() || void 0;
    }
    const tocHref = content.find('a[href*="/novel/"][href$="index.htm"]').first().attr("href");
    if (!tocHref) throw Error("\u672A\u627E\u5230\u5C0F\u8BF4\u76EE\u5F55\u94FE\u63A5\uFF0C\u7AD9\u70B9\u53EF\u80FD\u5DF2\u6539\u7248\u3002");
    const tocUrl = this.absolute(tocHref, detailUrl);
    const tocHtml = await this.fetchPage(tocUrl, "/");
    if (!tocHtml) throw Error("\u65E0\u6CD5\u83B7\u53D6\u5C0F\u8BF4\u76EE\u5F55\u3002");
    const toc = (0, import_cheerio.load)(tocHtml);
    const chapters = [];
    let chapterNumber = 0;
    toc("table.css tr").each((_, row) => {
      const tr = toc(row);
      if (tr.find("td.vcss").length) return;
      tr.find("td.ccss a").each((__, a) => {
        const link = toc(a);
        const name = link.text().trim();
        const href = link.attr("href");
        if (!name || !href) return;
        chapterNumber += 1;
        chapters.push({
          name,
          path: this.absolute(href, tocUrl),
          chapterNumber
        });
      });
    });
    novel.chapters = chapters;
    return novel;
  }
  async parseChapter(chapterPath) {
    const url = this.absolute(chapterPath, this.host);
    const html = await this.fetchPage(url, "/");
    if (!html) return "<p>\u7AE0\u8282\u52A0\u8F7D\u5931\u8D25\uFF1A\u7AD9\u70B9\u8981\u6C42\u9A8C\u8BC1\u6216\u767B\u5F55\uFF0C\u8BF7\u5728\u6765\u6E90\u83DC\u5355\u70B9\u300C\u767B\u5F55\u300D\u540E\u518D\u8BD5\u3002</p>";
    const $ = (0, import_cheerio.load)(html);
    const content = $("#content");
    content.find("ul#contentdp").remove();
    content.find("script,style").remove();
    content.find("img").each((_, img) => {
      const src = $(img).attr("src");
      if (src) $(img).attr("src", this.absolute(src, url));
    });
    return content.html() || "";
  }
  async searchNovels(searchTerm, pageNo) {
    var _a;
    const keyword = searchTerm.trim();
    if (!keyword) return [];
    const encoded = (0, import_urlencode.encode)(keyword, "gbk");
    const searchPath = `/modules/article/search.php?searchtype=articlename&searchkey=${encoded}&page=${pageNo}&charset=gbk`;
    const html = await this.fetchPage(searchPath, "/");
    const direct = this.parseCards(html, this.host + searchPath);
    if (direct.length) return direct;
    if (pageNo > 1) return [];
    let index = this.loadCachedIndex();
    if (!index) {
      const built = await this.buildIndex();
      if (built.length) index = { at: Date.now(), entries: built };
    }
    if (!((_a = index == null ? void 0 : index.entries) == null ? void 0 : _a.length)) return [];
    const needle = keyword.toLowerCase();
    return index.entries.filter(
      (e) => e.n.toLowerCase().includes(needle) || e.a.toLowerCase().includes(needle)
    ).slice(0, 60).map((e) => ({ name: e.n, path: e.p, cover: e.c }));
  }
};
var wenku8_default = new Wenku8Plugin();
