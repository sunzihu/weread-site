/* 服务端 API 封装（Key 在服务端，不下发浏览器） */
(function (global) {
  'use strict';

  const cache = new Map();
  let forceNext = false;

  /** 设为 true 后，下一次请求跳过服务端缓存（用于「刷新」按钮） */
  function setForce(v) {
    forceNext = Boolean(v);
  }

  async function request(path, { mem = true } = {}) {
    const force = forceNext;
    if (mem && !force && cache.has(path)) return cache.get(path);
    const url = force ? path + (path.includes('?') ? '&' : '?') + 'refresh=1' : path;
    const res = await fetch(url);
    let body;
    try {
      body = await res.json();
    } catch (_) {
      throw new Error('服务返回异常（HTTP ' + res.status + '）');
    }
    if (!res.ok) {
      const err = new Error(body.message || '请求失败');
      err.code = body.error;
      throw err;
    }
    const data = body.data !== undefined ? body.data : body;
    if (mem && !force) cache.set(path, data);
    return data;
  }

  const API = {
    health: () => request('/api/health', { mem: false }),
    user: () => request('/api/user'),
    readdata: (mode, baseTime) => {
      const q = new URLSearchParams({ mode });
      if (baseTime) q.set('baseTime', baseTime);
      return request('/api/readdata?' + q.toString());
    },
    years: () => request('/api/years'),
    shelf: () => request('/api/shelf'),
    notebooks: () => request('/api/notebooks'),
    book: (bookId) => request('/api/book/' + encodeURIComponent(bookId)),
    notes: (bookId) => request('/api/notes/' + encodeURIComponent(bookId)),
    hot: (bookId) => request('/api/hot/' + encodeURIComponent(bookId)),
    search: (q, scope) =>
      request('/api/search?' + new URLSearchParams({ q, scope: scope || 10 }).toString(), { mem: false }),
    clearCache: async () => {
      cache.clear();
      const res = await fetch('/api/cache/clear', { method: 'POST' });
      return res.json();
    },
    /** 验证并保存 API Key（写入服务端 .env，成功后清空全部缓存） */
    setKey: async (key) => {
      const res = await fetch('/api/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      let body;
      try {
        body = await res.json();
      } catch (_) {
        throw new Error('服务返回异常（HTTP ' + res.status + '）');
      }
      if (!res.ok) {
        const err = new Error(body.message || '保存失败');
        err.code = body.error;
        throw err;
      }
      cache.clear();
      return body;
    },
    clearMem: () => cache.clear(),
    setForce,
  };

  global.API = API;
})(window);
