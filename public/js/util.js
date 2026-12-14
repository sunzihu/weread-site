/* 通用工具 */
(function (global) {
  'use strict';

  /** HTML 转义，防止 XSS */
  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** 秒 → "X小时Y分钟" / "Y分钟" */
  function fmtDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    if (h === 0) return m + '分钟';
    if (m === 0) return h + '小时';
    return h + '小时' + m + '分钟';
  }

  /** 秒 → { h, m } 拆分，供大数字展示 */
  function splitDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    return { h: Math.floor(s / 3600), m: Math.round((s % 3600) / 60) };
  }

  /** 秒 → 小时（保留 1 位） */
  function toHours(sec) {
    return Math.round(((Number(sec) || 0) / 3600) * 10) / 10;
  }

  /** Unix 时间戳 → YYYY-MM-DD */
  function fmtDate(ts) {
    if (!ts) return '—';
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '—';
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /** Unix 时间戳 → YYYY-MM-DD HH:mm */
  function fmtDateTime(ts) {
    if (!ts) return '—';
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '—';
    const p = (n) => String(n).padStart(2, '0');
    return fmtDate(ts) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /** 相对时间 */
  function fmtAgo(ts) {
    if (!ts) return '';
    const diff = Math.floor(Date.now() / 1000) - Number(ts);
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + ' 天前';
    if (diff < 86400 * 365) return Math.floor(diff / 86400 / 30) + ' 个月前';
    return Math.floor(diff / 86400 / 365) + ' 年前';
  }

  /** 数字千分位 */
  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString('zh-CN');
  }

  /** 安全取数组 */
  function arr(v) {
    return Array.isArray(v) ? v : [];
  }

  /** 书籍封面（缺省占位） */
  const PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 90 120'%3E%3Crect width='90' height='120' fill='%23dfe3ea'/%3E%3Cpath d='M22 34h20a8 8 0 0 1 8 8v44a6 6 0 0 0-6-4H22zM68 34H48a8 8 0 0 0-8 8v44a6 6 0 0 1 6-4h22z' fill='%23b9c0cd'/%3E%3C/svg%3E";

  function cover(url) {
    return url ? esc(url) : PLACEHOLDER;
  }

  /** 从 readStat 数组里取某项数值 */
  function statValue(readStat, name) {
    const hit = arr(readStat).find((s) => s.stat === name);
    return hit ? hit.counts : '';
  }

  /** 书架条目统一结构 */
  function normalizeShelf(shelf) {
    const books = arr(shelf && shelf.books).map((b) => ({
      kind: 'book',
      id: b.bookId,
      title: b.title || '未命名',
      author: b.author || '',
      cover: b.cover || '',
      category: b.category || '',
      readUpdateTime: b.readUpdateTime || 0,
      updateTime: b.updateTime || 0,
      finishReading: b.finishReading === 1,
      secret: b.secret === 1,
      isTop: b.isTop === true || b.isTop === 1,
      readerLink: b.readerLink || '',
      deepLink: b.deepLink || '',
    }));

    const albums = arr(shelf && shelf.albums).map((a) => {
      const info = a.albumInfo || {};
      const extra = a.albumInfoExtra || {};
      return {
        kind: 'album',
        id: info.albumId,
        title: info.name || '未命名专辑',
        author: info.authorName || '',
        cover: info.cover || '',
        category: '有声书',
        readUpdateTime: extra.lectureReadUpdateTime || 0,
        updateTime: info.updateTime || 0,
        finishReading: false,
        secret: extra.secret === 1,
        isTop: extra.isTop === true || extra.isTop === 1,
        trackCount: info.trackCount || 0,
        finishStatus: info.finishStatus || '',
        intro: info.intro || '',
        readerLink: '',
        deepLink: '',
      };
    });

    const mp = shelf && shelf.mp ? 1 : 0;
    const total = books.length + albums.length + mp;
    const secretCount = books.filter((b) => b.secret).length + albums.filter((a) => a.secret).length + mp;
    return {
      books,
      albums,
      items: books.concat(albums),
      hasMp: mp === 1,
      total,
      secretCount,
      publicCount: total - secretCount,
      archives: arr(shelf && shelf.archive),
    };
  }

  /** 笔记本条目 */
  function normalizeNotebooks(nb) {
    const books = arr(nb && nb.books).map((item) => {
      const b = item.book || {};
      const reviewCount = Number(item.reviewCount) || 0;
      const noteCount = Number(item.noteCount) || 0;
      const bookmarkCount = Number(item.bookmarkCount) || 0;
      return {
        bookId: item.bookId || b.bookId,
        title: b.title || '未命名',
        author: b.author || '',
        cover: b.cover || '',
        readerLink: b.readerLink || '',
        deepLink: b.deepLink || '',
        reviewCount,
        noteCount,
        bookmarkCount,
        total: reviewCount + noteCount + bookmarkCount,
        readingProgress: item.readingProgress || 0,
        markedStatus: item.markedStatus === 1,
        sort: item.sort || 0,
      };
    });
    books.sort((a, b) => b.total - a.total);
    return {
      books,
      totalBookCount: (nb && nb.totalBookCount) || books.length,
      totalNoteCount: (nb && nb.totalNoteCount) || books.reduce((s, b) => s + b.total, 0),
    };
  }

  /** 读取当前主题 */
  function theme() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  }

  /** ECharts 主题色 */
  function palette() {
    const dark = theme() === 'dark';
    return {
      text: dark ? '#e8ecf3' : '#1b2330',
      sub: dark ? '#a3adbf' : '#566074',
      muted: dark ? '#6e7889' : '#8b94a6',
      grid: dark ? '#262d39' : '#eceff3',
      brand: dark ? '#5b93ff' : '#2f6fed',
      accent: dark ? '#f59b56' : '#f0883e',
      green: dark ? '#3ecf96' : '#1a9e6a',
      violet: dark ? '#a48bff' : '#7a5af8',
      series: dark
        ? ['#5b93ff', '#f59b56', '#3ecf96', '#a48bff', '#ff7a90', '#4cc9f0', '#ffd166', '#8ecae6']
        : ['#2f6fed', '#f0883e', '#1a9e6a', '#7a5af8', '#e5484d', '#0ea5e9', '#eab308', '#4f9da6'],
    };
  }

  /** 简易防抖 */
  function debounce(fn, wait) {
    let t;
    return function () {
      clearTimeout(t);
      const args = arguments;
      t = setTimeout(() => fn.apply(null, args), wait || 250);
    };
  }

  /** 简易内存缓存 */
  const store = new Map();
  function memGet(key) {
    return store.get(key);
  }
  function memSet(key, val) {
    store.set(key, val);
    return val;
  }

  global.U = {
    esc,
    fmtDuration,
    splitDuration,
    toHours,
    fmtDate,
    fmtDateTime,
    fmtAgo,
    fmtNum,
    arr,
    cover,
    PLACEHOLDER,
    statValue,
    normalizeShelf,
    normalizeNotebooks,
    theme,
    palette,
    debounce,
    memGet,
    memSet,
  };
})(window);
