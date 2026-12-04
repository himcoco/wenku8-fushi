import { fetchApi, fetchText } from '@libs/fetch';
import { Plugin } from '@/types/plugin';
import { FilterTypes, Filters } from '@libs/filterInputs';
import { load as parseHTML } from 'cheerio';
import { NovelStatus } from '@libs/novelStatus';
import { storage } from '@libs/storage';
import { encode } from 'urlencode';

/**
 * Wenku8 (轻小说文库) plugin for LNReader / Fushi.
 *
 * Verified against live pages on https://www.wenku8.cc on 2026-12-04:
 *   detail  : /book/2906.htm
 *   toc     : /novel/2/2906/index.htm
 *   chapter : /novel/2/2906/117212.htm
 *
 * Notes:
 *  - The site is GBK encoded, so every fetchText call passes 'gbk'.
 *  - The site rate limits aggressively (429). Requests are serialized with a
 *    configurable gap and exponential backoff.
 *  - The site may redirect to login.php. Use Fushi's "Log in" on the source
 *    menu so the session is attached to subsequent requests, or paste a Cookie
 *    string in plugin settings.
 */
class Wenku8Plugin implements Plugin.PluginBase {
  id = 'wenku8';
  name = '轻小说文库 Wenku8';
  icon = 'src/zh/wenku8/icon.png';
  site = 'https://www.wenku8.cc';
  version = '1.0.0';

  imageRequestInit: Plugin.ImageRequestInit = {
    headers: {
      Referer: 'https://www.wenku8.cc/',
    },
  };

  webStorageUtilized = true;

  pluginSettings = {
    host: {
      value: 'https://www.wenku8.cc',
      label: '站点域名（www.wenku8.cc 或 www.wenku8.net）',
      type: 'Text',
    },
    cookie: {
      value: '',
      label: 'Cookie（可选；站点要求登录时粘贴浏览器 Cookie）',
      type: 'Text',
    },
    delayMs: {
      value: '3000',
      label: '请求间隔毫秒（站点限流严格，建议 ≥ 3000）',
      type: 'Text',
    },
  };

  filters = {
    sort: {
      label: '排序',
      options: [
        { label: '热门', value: 'allvisit' },
        { label: '更新', value: 'lastupdate' },
        { label: '新书', value: 'postdate' },
        { label: '全本', value: 'full' },
      ],
      type: FilterTypes.Picker,
      value: 'allvisit',
    },
  } satisfies Filters;

  /** Last request timestamp, used to serialize requests. */
  private lastFetch = 0;

  private get host(): string {
    return (storage.get('host') as string) || this.site;
  }

  private get cookie(): string {
    return (storage.get('cookie') as string) || '';
  }

  private get delayMs(): number {
    const raw = Number(storage.get('delayMs'));
    return Number.isFinite(raw) && raw >= 0 ? raw : 3000;
  }

  private async waitSlot(): Promise<void> {
    const wait = this.delayMs - (Date.now() - this.lastFetch);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.lastFetch = Date.now();
  }

  /** GBK fetch with retry on 429 / empty responses. */
  private async fetchHtml(url: string): Promise<string> {
    const init: RequestInit = {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
        Referer: this.host + '/',
        Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
    };

    for (let attempt = 0; attempt < 3; attempt++) {
      await this.waitSlot();
      const body = await fetchText(url, init, 'gbk');
      if (body) return body;

      // fetchText hides status codes; probe with fetchApi to distinguish 429.
      const probe = await fetchApi(url, init);
      if (probe.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 3000 * (attempt + 1)));
        continue;
      }
      break;
    }
    return '';
  }

  private absolute(pathOrUrl: string, base: string): string {
    if (!pathOrUrl) return '';
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    if (pathOrUrl.startsWith('//')) return 'https:' + pathOrUrl;
    if (pathOrUrl.startsWith('/')) return this.host + pathOrUrl;
    return new URL(pathOrUrl, base).toString();
  }

  private https(url: string): string | undefined {
    if (!url) return undefined;
    return url.replace(/^http:\/\//, 'https://');
  }

  /** Parse the book cards used by toplist / articlelist / search pages. */
  private parseCards(html: string, base: string): Plugin.NovelItem[] {
    if (!html) return [];
    const $ = parseHTML(html);
    const novels: Plugin.NovelItem[] = [];

    // Single-result search pages put the book in #content directly.
    const singleHref = $('#content a[href*="bid="]').first().attr('href');
    if (singleHref) {
      const bidMatch = singleHref.match(/bid=(\d+)/);
      if (bidMatch) {
        novels.push({
          name: $('#content table span b').first().text().trim() || 'Untitled',
          path: `/book/${bidMatch[1]}.htm`,
          cover: this.https($('#content img').first().attr('src')),
        });
        return novels;
      }
    }

    // Standard card layout in the open-source client:
    // #content > div[style="width:373px;height:136px;..."]
    $('#content div[style*="width:373px"]').each((_, el) => {
      const item = $(el);
      const path = item.find('div a').first().attr('href');
      const name = item.find('a').first().attr('title') || item.find('div a').first().text().trim();
      if (!path || !name) return;
      novels.push({
        name: name.trim(),
        path: this.absolute(path, base),
        cover: this.https(item.find('img').first().attr('src')),
      });
    });

    // Fallback for newer list markup (recommendation grid).
    if (!novels.length) {
      $('#content a[href*="/book/"][href$=".htm"]').each((_, el) => {
        const link = $(el);
        const href = link.attr('href');
        const name = link.attr('title') || link.text().trim();
        if (!href || !name) return;
        const img = link.find('img').first().attr('src');
        novels.push({
          name: name.trim(),
          path: this.absolute(href, base),
          cover: this.https(img),
        });
      });
    }

    return novels;
  }

  resolveUrl = (path: string, isNovel?: boolean) => this.absolute(path, this.host);

  async popularNovels(
    pageNo: number,
    options: Plugin.PopularNovelsOptions,
  ): Promise<Plugin.NovelItem[]> {
    const sort = options?.filters?.sort?.value || 'allvisit';
    let url: string;

    if (sort === 'full') {
      url = `${this.host}/modules/article/articlelist.php?fullflag=1&page=${pageNo}&charset=gbk`;
    } else {
      const effective = options?.showLatestNovels ? 'lastupdate' : sort;
      url = `${this.host}/modules/article/toplist.php?sort=${effective}&page=${pageNo}&charset=gbk`;
    }

    const html = await this.fetchHtml(url);
    return this.parseCards(html, url);
  }

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const detailUrl = this.absolute(novelPath, this.host);
    const html = await this.fetchHtml(detailUrl);
    if (!html) throw Error('无法获取小说详情，请检查网络或站点登录状态');

    const $ = parseHTML(html);
    const content = $('#content');
    const novel: Plugin.SourceNovel = {
      path: novelPath,
      name: content.find('table').eq(0).find('span').eq(0).find('b').first().text().trim() || 'Untitled',
    };

    novel.cover = this.https(content.find('img').first().attr('src'));

    const rows = content.find('table').eq(0).find('tr');
    rows.each((_, row) => {
      const cells = $(row).find('td');
      cells.each((__, cell) => {
        const text = $(cell).text().trim();
        if (text.startsWith('小说作者：')) novel.author = text.slice(5).trim();
        if (text.startsWith('作者：')) novel.author = text.slice(3).trim();
        if (text.startsWith('文章状态：')) {
          const status = text.slice(5).trim();
          novel.status =
            status.includes('完结') || status.includes('完本')
              ? NovelStatus.Completed
              : status.includes('连载')
                ? NovelStatus.Ongoing
                : NovelStatus.Unknown;
        }
      });
    });

    const tags = content.find('span.hottext').filter((_, el) =>
      $(el).text().includes('作品Tags'),
    ).first().text().replace('作品Tags：', '').trim();
    if (tags) novel.genres = tags.split(/\s+/).join(', ');

    const summaryLabel = content.find('span.hottext').filter((_, el) =>
      $(el).text().includes('内容简介'),
    ).first();
    if (summaryLabel.length) {
      novel.summary = summaryLabel.nextAll('span').first().html() || undefined;
    }

    // TOC link: /novel/<category>/<aid>/index.htm
    const tocHref = content.find('a[href*="/novel/"][href$="index.htm"]').first().attr('href');
    if (!tocHref) throw Error('未找到小说目录链接，站点可能已改版');

    const tocUrl = this.absolute(tocHref, detailUrl);
    const tocHtml = await this.fetchHtml(tocUrl);
    if (!tocHtml) throw Error('无法获取小说目录');

    const toc = parseHTML(tocHtml);
    const chapters: Plugin.ChapterItem[] = [];
    let chapterNumber = 0;

    toc('table.css tr').each((_, row) => {
      const tr = toc(row);
      if (tr.find('td.vcss').length) return;
      tr.find('td.ccss a').each((__, a) => {
        const link = toc(a);
        const name = link.text().trim();
        const href = link.attr('href');
        if (!name || !href) return;
        chapterNumber += 1;
        chapters.push({
          name,
          path: this.absolute(href, tocUrl),
          chapterNumber,
        });
      });
    });

    novel.chapters = chapters;
    return novel;
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const url = this.absolute(chapterPath, this.host);
    const html = await this.fetchHtml(url);
    if (!html) return '<p>章节加载失败，请检查网络或站点登录状态</p>';

    const $ = parseHTML(html);
    const content = $('#content');
    // Remove the site's promo lines at the top and bottom of the chapter.
    content.find('ul#contentdp').remove();
    content.find('script,style').remove();
    content.find('img').each((_, img) => {
      const src = $(img).attr('src');
      if (src) $(img).attr('src', this.absolute(src, url));
    });

    return content.html() || '';
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    const keyword = encode(searchTerm, 'gbk');
    const url = `${this.host}/modules/article/search.php?searchtype=articlename&searchkey=${keyword}&page=${pageNo}&charset=gbk`;
    const html = await this.fetchHtml(url);
    return this.parseCards(html, url);
  }
}

export default new Wenku8Plugin();
