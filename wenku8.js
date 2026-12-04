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
var Wenku8Plugin = class {
  constructor() {
    __publicField(this, "id", "wenku8");
    __publicField(this, "name", "\u8F7B\u5C0F\u8BF4\u6587\u5E93 Wenku8");
    __publicField(this, "icon", "src/zh/wenku8/icon.png");
    __publicField(this, "site", "https://www.wenku8.cc");
    __publicField(this, "version", "1.0.0");
    __publicField(this, "imageRequestInit", {
      headers: {
        Referer: "https://www.wenku8.cc/"
      }
    });
    __publicField(this, "webStorageUtilized", true);
    __publicField(this, "pluginSettings", {
      host: {
        value: "https://www.wenku8.cc",
        label: "\u7AD9\u70B9\u57DF\u540D\uFF08www.wenku8.cc \u6216 www.wenku8.net\uFF09",
        type: "Text"
      },
      cookie: {
        value: "",
        label: "Cookie\uFF08\u53EF\u9009\uFF1B\u7AD9\u70B9\u8981\u6C42\u767B\u5F55\u65F6\u7C98\u8D34\u6D4F\u89C8\u5668 Cookie\uFF09",
        type: "Text"
      },
      delayMs: {
        value: "3000",
        label: "\u8BF7\u6C42\u95F4\u9694\u6BEB\u79D2\uFF08\u7AD9\u70B9\u9650\u6D41\u4E25\u683C\uFF0C\u5EFA\u8BAE \u2265 3000\uFF09",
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
          { label: "\u5168\u672C", value: "full" }
        ],
        type: import_filterInputs.FilterTypes.Picker,
        value: "allvisit"
      }
    });
    /** Last request timestamp, used to serialize requests. */
    __publicField(this, "lastFetch", 0);
    __publicField(this, "resolveUrl", (path, isNovel) => this.absolute(path, this.host));
  }
  get host() {
    return import_storage.storage.get("host") || this.site;
  }
  get cookie() {
    return import_storage.storage.get("cookie") || "";
  }
  get delayMs() {
    const raw = Number(import_storage.storage.get("delayMs"));
    return Number.isFinite(raw) && raw >= 0 ? raw : 3e3;
  }
  async waitSlot() {
    const wait = this.delayMs - (Date.now() - this.lastFetch);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.lastFetch = Date.now();
  }
  /** GBK fetch with retry on 429 / empty responses. */
  async fetchHtml(url) {
    const init = {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
        Referer: this.host + "/",
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        ...this.cookie ? { Cookie: this.cookie } : {}
      }
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      await this.waitSlot();
      const body = await (0, import_fetch.fetchText)(url, init, "gbk");
      if (body) return body;
      const probe = await (0, import_fetch.fetchApi)(url, init);
      if (probe.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 3e3 * (attempt + 1)));
        continue;
      }
      break;
    }
    return "";
  }
  absolute(pathOrUrl, base) {
    if (!pathOrUrl) return "";
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    if (pathOrUrl.startsWith("//")) return "https:" + pathOrUrl;
    if (pathOrUrl.startsWith("/")) return this.host + pathOrUrl;
    return new URL(pathOrUrl, base).toString();
  }
  https(url) {
    if (!url) return void 0;
    return url.replace(/^http:\/\//, "https://");
  }
  /** Parse the book cards used by toplist / articlelist / search pages. */
  parseCards(html, base) {
    if (!html) return [];
    const $ = (0, import_cheerio.load)(html);
    const novels = [];
    const singleHref = $('#content a[href*="bid="]').first().attr("href");
    if (singleHref) {
      const bidMatch = singleHref.match(/bid=(\d+)/);
      if (bidMatch) {
        novels.push({
          name: $("#content table span b").first().text().trim() || "Untitled",
          path: `/book/${bidMatch[1]}.htm`,
          cover: this.https($("#content img").first().attr("src"))
        });
        return novels;
      }
    }
    $('#content div[style*="width:373px"]').each((_, el) => {
      const item = $(el);
      const path = item.find("div a").first().attr("href");
      const name = item.find("a").first().attr("title") || item.find("div a").first().text().trim();
      if (!path || !name) return;
      novels.push({
        name: name.trim(),
        path: this.absolute(path, base),
        cover: this.https(item.find("img").first().attr("src"))
      });
    });
    if (!novels.length) {
      $('#content a[href*="/book/"][href$=".htm"]').each((_, el) => {
        const link = $(el);
        const href = link.attr("href");
        const name = link.attr("title") || link.text().trim();
        if (!href || !name) return;
        const img = link.find("img").first().attr("src");
        novels.push({
          name: name.trim(),
          path: this.absolute(href, base),
          cover: this.https(img)
        });
      });
    }
    return novels;
  }
  async popularNovels(pageNo, options) {
    var _a, _b;
    const sort = ((_b = (_a = options == null ? void 0 : options.filters) == null ? void 0 : _a.sort) == null ? void 0 : _b.value) || "allvisit";
    let url;
    if (sort === "full") {
      url = `${this.host}/modules/article/articlelist.php?fullflag=1&page=${pageNo}&charset=gbk`;
    } else {
      const effective = (options == null ? void 0 : options.showLatestNovels) ? "lastupdate" : sort;
      url = `${this.host}/modules/article/toplist.php?sort=${effective}&page=${pageNo}&charset=gbk`;
    }
    const html = await this.fetchHtml(url);
    return this.parseCards(html, url);
  }
  async parseNovel(novelPath) {
    const detailUrl = this.absolute(novelPath, this.host);
    const html = await this.fetchHtml(detailUrl);
    if (!html) throw Error("\u65E0\u6CD5\u83B7\u53D6\u5C0F\u8BF4\u8BE6\u60C5\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u7AD9\u70B9\u767B\u5F55\u72B6\u6001");
    const $ = (0, import_cheerio.load)(html);
    const content = $("#content");
    const novel = {
      path: novelPath,
      name: content.find("table").eq(0).find("span").eq(0).find("b").first().text().trim() || "Untitled"
    };
    novel.cover = this.https(content.find("img").first().attr("src"));
    const rows = content.find("table").eq(0).find("tr");
    rows.each((_, row) => {
      const cells = $(row).find("td");
      cells.each((__, cell) => {
        const text = $(cell).text().trim();
        if (text.startsWith("\u5C0F\u8BF4\u4F5C\u8005\uFF1A")) novel.author = text.slice(5).trim();
        if (text.startsWith("\u4F5C\u8005\uFF1A")) novel.author = text.slice(3).trim();
        if (text.startsWith("\u6587\u7AE0\u72B6\u6001\uFF1A")) {
          const status = text.slice(5).trim();
          novel.status = status.includes("\u5B8C\u7ED3") || status.includes("\u5B8C\u672C") ? import_novelStatus.NovelStatus.Completed : status.includes("\u8FDE\u8F7D") ? import_novelStatus.NovelStatus.Ongoing : import_novelStatus.NovelStatus.Unknown;
        }
      });
    });
    const tags = content.find("span.hottext").filter(
      (_, el) => $(el).text().includes("\u4F5C\u54C1Tags")
    ).first().text().replace("\u4F5C\u54C1Tags\uFF1A", "").trim();
    if (tags) novel.genres = tags.split(/\s+/).join(", ");
    const summaryLabel = content.find("span.hottext").filter(
      (_, el) => $(el).text().includes("\u5185\u5BB9\u7B80\u4ECB")
    ).first();
    if (summaryLabel.length) {
      novel.summary = summaryLabel.nextAll("span").first().html() || void 0;
    }
    const tocHref = content.find('a[href*="/novel/"][href$="index.htm"]').first().attr("href");
    if (!tocHref) throw Error("\u672A\u627E\u5230\u5C0F\u8BF4\u76EE\u5F55\u94FE\u63A5\uFF0C\u7AD9\u70B9\u53EF\u80FD\u5DF2\u6539\u7248");
    const tocUrl = this.absolute(tocHref, detailUrl);
    const tocHtml = await this.fetchHtml(tocUrl);
    if (!tocHtml) throw Error("\u65E0\u6CD5\u83B7\u53D6\u5C0F\u8BF4\u76EE\u5F55");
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
    const html = await this.fetchHtml(url);
    if (!html) return "<p>\u7AE0\u8282\u52A0\u8F7D\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u7AD9\u70B9\u767B\u5F55\u72B6\u6001</p>";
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
    const keyword = (0, import_urlencode.encode)(searchTerm, "gbk");
    const url = `${this.host}/modules/article/search.php?searchtype=articlename&searchkey=${keyword}&page=${pageNo}&charset=gbk`;
    const html = await this.fetchHtml(url);
    return this.parseCards(html, url);
  }
};
var wenku8_default = new Wenku8Plugin();
