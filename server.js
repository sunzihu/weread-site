/**
 * 微信读书个人分析站 —— 本地服务
 * 零依赖：静态托管 + 官方 Agent 网关代理 + 磁盘缓存
 * API Key 只在服务端读取，不会下发到浏览器。
 */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const CACHE_DIR = path.join(ROOT, 'data', 'cache');
const PORT = Number(process.env.PORT || 8787);
const GATEWAY_HOST = 'i.weread.qq.com';
const GATEWAY_PATH = '/api/agent/gateway';
const SKILL_VERSION = '1.0.6';

fs.mkdirSync(CACHE_DIR, { recursive: true });

/* ---------------- API Key ---------------- */

const ENV_FILE = path.join(ROOT, '.env');
const KEY_LINE_RE = /^\s*WEREAD_API_KEY\s*=/;

function keyHint(key) {
  return key ? `${key.slice(0, 6)}****${key.slice(-4)}` : '';
}

/**
 * 读取 Key。.env 优先于系统环境变量：
 * 页面保存的 Key 写入 .env，必须优先生效，否则会被环境变量覆盖。
 */
function loadKey() {
  if (fs.existsSync(ENV_FILE)) {
    const line = fs
      .readFileSync(ENV_FILE, 'utf8')
      .split(/\r?\n/)
      .find((l) => KEY_LINE_RE.test(l));
    if (line) {
      const v = line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '');
      if (v) return { key: v, source: '.env 文件' };
    }
  }
  if (process.env.WEREAD_API_KEY) {
    return { key: process.env.WEREAD_API_KEY.trim(), source: '系统环境变量' };
  }
  return { key: '', source: '' };
}

/** 写入 .env，保留文件内其他配置行 */
function saveKeyToEnv(key) {
  let lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/) : [];
  const next = `WEREAD_API_KEY=${key}`;
  const idx = lines.findIndex((l) => KEY_LINE_RE.test(l));
  if (idx >= 0) lines[idx] = next;
  else lines = [next, ...lines.filter((l) => l.trim() !== '')];
  fs.writeFileSync(ENV_FILE, lines.join('\n').replace(/\n+$/, '') + '\n', 'utf8');
  try {
    fs.chmodSync(ENV_FILE, 0o600);
  } catch (_) {
    /* Windows 上权限位不生效，忽略 */
  }
}

let KEY_INFO = loadKey();
let API_KEY = KEY_INFO.key;

/* ---------------- 缓存 ---------------- */

const TTL = {
  user: 6 * 3600e3,
  readdata: 3600e3,
  years: 6 * 3600e3,
  shelf: 3600e3,
  notebooks: 3600e3,
  book: 1800e3,
  notes: 1800e3,
  hot: 6 * 3600e3,
  search: 600e3,
};

function cachePath(key) {
  const safe = key.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 90);
  const hash = crypto.createHash('md5').update(key).digest('hex').slice(0, 8);
  return path.join(CACHE_DIR, `${safe}-${hash}.json`);
}

function cacheGet(key, ttl) {
  const file = cachePath(key);
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Date.now() - raw.t < ttl) return raw.d;
  } catch (_) {
    /* 缓存缺失或损坏，按未命中处理 */
  }
  return null;
}

function cacheSet(key, data) {
  try {
    fs.writeFileSync(cachePath(key), JSON.stringify({ t: Date.now(), d: data }));
  } catch (e) {
    console.warn('[cache] 写入失败:', e.message);
  }
}

function cacheClear() {
  let n = 0;
  for (const f of fs.readdirSync(CACHE_DIR)) {
    if (f.endsWith('.json')) {
      fs.unlinkSync(path.join(CACHE_DIR, f));
      n++;
    }
  }
  return n;
}

/* ---------------- 网关调用 ---------------- */

function callGateway(body, key = API_KEY) {
  return new Promise((resolve, reject) => {
    if (!key) return reject(new Error('MISSING_KEY'));
    const payload = JSON.stringify({ ...body, skill_version: SKILL_VERSION });
    const req = https.request(
      {
        hostname: GATEWAY_HOST,
        path: GATEWAY_PATH,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 20000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          try {
            resolve(JSON.parse(text));
          } catch (_) {
            reject(new Error(`网关返回非 JSON（HTTP ${res.statusCode}）`));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('网关请求超时')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function gw(body, { cacheKey, ttl, force } = {}) {
  if (cacheKey && !force) {
    const hit = cacheGet(cacheKey, ttl);
    if (hit) return { data: hit, cached: true };
  }
  const data = await callGateway(body);
  if (data && data.errcode && data.errcode !== 0) {
    const err = new Error(data.errmsg || `接口错误 errcode=${data.errcode}`);
    err.errcode = data.errcode;
    throw err;
  }
  if (cacheKey) cacheSet(cacheKey, data);
  return { data, cached: false };
}

/* ---------------- 业务聚合 ---------------- */

/** 笔记本全量分页：count + lastSort 游标，直到 hasMore=0 */
async function fetchAllNotebooks(force) {
  const key = 'notebooks-all';
  if (!force) {
    const hit = cacheGet(key, TTL.notebooks);
    if (hit) return { data: hit, cached: true };
  }
  const books = [];
  let lastSort;
  let totalBookCount = 0;
  let totalNoteCount = 0;
  for (let page = 0; page < 50; page++) {
    const body = { api_name: '/user/notebooks', count: 100 };
    if (lastSort) body.lastSort = lastSort;
    const { data } = await gw(body);
    if (page === 0) {
      totalBookCount = data.totalBookCount || 0;
      totalNoteCount = data.totalNoteCount || 0;
    }
    const list = data.books || [];
    books.push(...list);
    if (!data.hasMore || !list.length) break;
    lastSort = list[list.length - 1].sort;
    if (!lastSort) break;
  }
  const result = { totalBookCount, totalNoteCount, books };
  cacheSet(key, result);
  return { data: result, cached: false };
}

/** 历年数据：从注册年份到今年，逐自然年取 annually，用于年度趋势 + 日历热力图 */
async function fetchYears(force) {
  const key = 'years-all';
  if (!force) {
    const hit = cacheGet(key, TTL.years);
    if (hit) return { data: hit, cached: true };
  }
  const { data: overall } = await gw(
    { api_name: '/readdata/detail', mode: 'overall' },
    { cacheKey: 'readdata-overall', ttl: TTL.readdata, force }
  );
  const registTime = overall.registTime || Math.floor(Date.now() / 1000);
  const startYear = new Date(registTime * 1000).getFullYear();
  const nowYear = new Date().getFullYear();
  const years = [];
  for (let y = startYear; y <= nowYear; y++) {
    const baseTime = Math.floor(new Date(y, 6, 1).getTime() / 1000);
    try {
      const { data } = await gw(
        { api_name: '/readdata/detail', mode: 'annually', baseTime },
        { cacheKey: `readdata-annually-${y}`, ttl: TTL.years, force }
      );
      years.push({
        year: y,
        totalReadTime: data.totalReadTime || 0,
        readDays: data.readDays || 0,
        dayAverageReadTime: data.dayAverageReadTime || 0,
        readStat: data.readStat || [],
        readTimes: data.readTimes || {},
        dailyReadTimes: data.dailyReadTimes || {},
        preferCategory: data.preferCategory || [],
        preferAuthor: data.preferAuthor || [],
        readLongest: data.readLongest || [],
        readRate: data.readRate,
        wrReadTime: data.wrReadTime,
        wrListenTime: data.wrListenTime,
        shareInfo: data.shareInfo || null,
      });
    } catch (e) {
      console.warn(`[years] ${y} 年数据获取失败:`, e.message);
    }
  }
  const result = { startYear, nowYear, years };
  cacheSet(key, result);
  return { data: result, cached: false };
}

/** 单本书聚合：基础信息 + 进度 + 逐日阅读 */
async function fetchBook(bookId, force) {
  const [info, progress, readinfo, chapters] = await Promise.all([
    gw({ api_name: '/book/info', bookId }, { cacheKey: `book-info-${bookId}`, ttl: TTL.book, force }).catch(
      () => ({ data: null })
    ),
    gw({ api_name: '/book/getprogress', bookId }, { cacheKey: `book-progress-${bookId}`, ttl: TTL.book, force }).catch(
      () => ({ data: null })
    ),
    gw({ api_name: '/book/readinfo', bookId }, { cacheKey: `book-readinfo-${bookId}`, ttl: TTL.book, force }).catch(
      () => ({ data: null })
    ),
    gw({ api_name: '/book/chapterinfo', bookId }, { cacheKey: `chapters-${bookId}`, ttl: TTL.book }).catch(
      () => ({ data: null })
    ),
  ]);
  return {
    info: info.data,
    progress: progress.data,
    readinfo: readinfo.data,
    chapterCount: chapters.data && Array.isArray(chapters.data.chapters) ? chapters.data.chapters.length : 0,
    cached: info.cached && progress.cached && readinfo.cached,
  };
}

/** 单本书笔记：划线 + 个人想法/点评（分页取全） */
async function fetchNotes(bookId, force) {
  const key = `notes-${bookId}`;
  if (!force) {
    const hit = cacheGet(key, TTL.notes);
    if (hit) return { data: hit, cached: true };
  }
  const { data: marks } = await gw({ api_name: '/book/bookmarklist', bookId });
  const reviews = [];
  let synckey = 0;
  for (let page = 0; page < 20; page++) {
    const { data } = await gw({ api_name: '/review/list/mine', bookid: bookId, count: 100, synckey });
    const list = data.reviews || [];
    reviews.push(...list);
    if (!data.hasMore || !list.length) break;
    synckey = data.synckey;
    if (!synckey) break;
  }
  // bookmarklist 只返回有划线的章节，想法可能落在其他章节，需补完整目录
  let chapters = marks.chapters || [];
  try {
    const { data: ci } = await gw(
      { api_name: '/book/chapterinfo', bookId },
      { cacheKey: `chapters-${bookId}`, ttl: TTL.book }
    );
    if (ci && Array.isArray(ci.chapters) && ci.chapters.length) chapters = ci.chapters;
  } catch (e) {
    console.warn(`[notes] ${bookId} 章节目录获取失败，退回划线章节:`, e.message);
  }
  const result = {
    book: marks.book || null,
    chapters,
    underlines: marks.updated || [],
    reviews,
  };
  cacheSet(key, result);
  return { data: result, cached: false };
}

/* ---------------- HTTP 工具 ---------------- */

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/** 读取并解析 JSON 请求体，限制大小防内存膨胀 */
function readBody(req, max = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        req.destroy();
        reject(new Error('请求体过大'));
      } else {
        chunks.push(c);
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (_) {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      // 单页应用兜底
      fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) {
          res.writeHead(404);
          return res.end('Not found');
        }
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(buf);
  });
}

/* ---------------- 路由 ---------------- */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;
  const force = url.searchParams.get('refresh') === '1';

  if (!p.startsWith('/api/')) return serveStatic(req, res, p);

  try {
    /* 健康检查 / Key 状态（不回传 Key 本身） */
    if (p === '/api/health') {
      return sendJSON(res, 200, {
        ok: true,
        hasKey: Boolean(API_KEY),
        keyHint: keyHint(API_KEY),
        keySource: KEY_INFO.source,
        envKeyHint: process.env.WEREAD_API_KEY ? keyHint(process.env.WEREAD_API_KEY.trim()) : '',
        skillVersion: SKILL_VERSION,
      });
    }

    /* 修改 API Key：仅本机可调用，验证通过才落盘 */
    if (p === '/api/key' && req.method === 'POST') {
      const addr = req.socket.remoteAddress || '';
      if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(addr)) {
        return sendJSON(res, 403, { error: 'FORBIDDEN', message: '仅允许从本机修改 API Key' });
      }
      let body;
      try {
        body = await readBody(req);
      } catch (e) {
        return sendJSON(res, 400, { error: 'BAD_BODY', message: e.message });
      }
      const key = String(body.key || '').trim();
      if (!/^wrk-[A-Za-z0-9]{8,}$/.test(key)) {
        return sendJSON(res, 400, {
          error: 'BAD_KEY',
          message: 'Key 格式不正确，应为 wrk- 开头、后面跟字母或数字',
        });
      }

      let user = null;
      try {
        const data = await callGateway({ api_name: '/user' }, key);
        if (data && data.errcode && data.errcode !== 0) {
          throw new Error(data.errmsg || `接口错误 errcode=${data.errcode}`);
        }
        user = data;
      } catch (e) {
        return sendJSON(res, 400, {
          error: 'KEY_INVALID',
          message: '验证失败，Key 未被微信读书接受：' + e.message,
        });
      }

      saveKeyToEnv(key);
      API_KEY = key;
      KEY_INFO = { key, source: '.env 文件' };
      process.env.WEREAD_API_KEY = key; // 保持与内存一致，避免回退到旧环境变量
      const removed = cacheClear(); // 换账号必须清旧数据
      console.log(`[key] 已更新 API Key（${keyHint(key)}），清理 ${removed} 个缓存文件`);
      return sendJSON(res, 200, {
        ok: true,
        keyHint: keyHint(key),
        keySource: KEY_INFO.source,
        cacheRemoved: removed,
        user,
      });
    }

    if (!API_KEY) {
      return sendJSON(res, 401, {
        error: 'MISSING_KEY',
        message: '未配置 WEREAD_API_KEY。请设置环境变量，或在项目根目录创建 .env 写入 WEREAD_API_KEY=wrk-xxxx',
      });
    }

    if (p === '/api/user') {
      const r = await gw({ api_name: '/user' }, { cacheKey: 'user', ttl: TTL.user, force });
      return sendJSON(res, 200, r);
    }

    if (p === '/api/readdata') {
      const mode = url.searchParams.get('mode') || 'monthly';
      if (!['weekly', 'monthly', 'annually', 'overall'].includes(mode)) {
        return sendJSON(res, 400, { error: 'BAD_MODE', message: 'mode 非法' });
      }
      const baseTime = url.searchParams.get('baseTime');
      const body = { api_name: '/readdata/detail', mode };
      if (baseTime) body.baseTime = Number(baseTime);
      const r = await gw(body, {
        cacheKey: `readdata-${mode}${baseTime ? '-' + baseTime : ''}`,
        ttl: TTL.readdata,
        force,
      });
      return sendJSON(res, 200, r);
    }

    if (p === '/api/years') {
      const r = await fetchYears(force);
      return sendJSON(res, 200, r);
    }

    if (p === '/api/shelf') {
      const r = await gw({ api_name: '/shelf/sync' }, { cacheKey: 'shelf', ttl: TTL.shelf, force });
      return sendJSON(res, 200, r);
    }

    if (p === '/api/notebooks') {
      const r = await fetchAllNotebooks(force);
      return sendJSON(res, 200, r);
    }

    if (p.startsWith('/api/book/')) {
      const bookId = decodeURIComponent(p.slice('/api/book/'.length));
      if (!bookId) return sendJSON(res, 400, { error: 'BAD_BOOK', message: '缺少 bookId' });
      const r = await fetchBook(bookId, force);
      return sendJSON(res, 200, { data: r, cached: r.cached });
    }

    if (p.startsWith('/api/notes/')) {
      const bookId = decodeURIComponent(p.slice('/api/notes/'.length));
      if (!bookId) return sendJSON(res, 400, { error: 'BAD_BOOK', message: '缺少 bookId' });
      const r = await fetchNotes(bookId, force);
      return sendJSON(res, 200, r);
    }

    if (p.startsWith('/api/hot/')) {
      const bookId = decodeURIComponent(p.slice('/api/hot/'.length));
      const r = await gw(
        { api_name: '/book/bestbookmarks', bookId, chapterUid: 0 },
        { cacheKey: `hot-${bookId}`, ttl: TTL.hot, force }
      );
      return sendJSON(res, 200, r);
    }

    if (p === '/api/search') {
      const keyword = (url.searchParams.get('q') || '').trim();
      if (!keyword) return sendJSON(res, 400, { error: 'BAD_QUERY', message: '缺少关键词 q' });
      const scope = Number(url.searchParams.get('scope') || 10);
      const r = await gw(
        { api_name: '/store/search', keyword, scope, context: `站内搜索：${keyword}` },
        { cacheKey: `search-${scope}-${keyword}`, ttl: TTL.search }
      );
      return sendJSON(res, 200, r);
    }

    if (p === '/api/cache/clear' && req.method === 'POST') {
      const n = cacheClear();
      return sendJSON(res, 200, { ok: true, removed: n });
    }

    return sendJSON(res, 404, { error: 'NOT_FOUND', message: `未知接口 ${p}` });
  } catch (e) {
    console.error(`[api] ${p} 失败:`, e.message);
    const status = e.message === 'MISSING_KEY' ? 401 : 502;
    sendJSON(res, status, { error: 'UPSTREAM', message: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  微信读书分析站已启动`);
  console.log(`  ➜ http://127.0.0.1:${PORT}\n`);
  if (!API_KEY) {
    console.warn('  ⚠ 未检测到 WEREAD_API_KEY，接口将返回 401。');
    console.warn('    设置环境变量，或在项目根目录创建 .env 写入 WEREAD_API_KEY=wrk-xxxx\n');
  } else {
    console.log(`  ✓ API Key 已加载（${API_KEY.slice(0, 6)}****）\n`);
  }
});
