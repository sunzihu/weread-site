/* 路由与全局 */
(function (global) {
  'use strict';

  const ROUTES = {
    overview: { title: '总览', desc: '你的阅读全貌', render: (v) => OverviewView.render(v) },
    stats: { title: '阅读统计', desc: '周 / 月 / 年 / 累计 四个维度', render: (v) => StatsView.render(v) },
    shelf: { title: '我的书架', desc: '全部书籍与有声书', render: (v) => ShelfView.render(v) },
    notes: { title: '笔记划线', desc: '有笔记的书与导出', render: (v, p) => NotesView.render(v, p) },
    search: { title: '找书', desc: '搜索微信读书书城', render: (v, p) => SearchView.render(v, p) },
    settings: { title: '设置', desc: '连接状态与缓存', render: (v) => SettingsView.render(v) },
    book: { title: '书籍详情', desc: '', render: (v, id) => BookView.render(v, id) },
  };

  const view = document.getElementById('view');
  let current = '';

  function parse() {
    const hash = location.hash.replace(/^#\/?/, '');
    const [name, ...rest] = hash.split('/');
    return { name: name || 'overview', param: rest.join('/') };
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  async function route() {
    const { name, param } = parse();
    const def = ROUTES[name] || ROUTES.overview;
    const key = name + (param ? '/' + param : '');
    current = key;

    document.getElementById('pageTitle').textContent = def.title;
    document.getElementById('pageDesc').textContent = def.desc;
    document.querySelectorAll('.nav-item').forEach((a) => {
      a.classList.toggle('active', a.dataset.route === name || (name === 'book' && a.dataset.route === 'shelf'));
    });

    Charts.disposeIn(view);
    window.scrollTo({ top: 0 });

    try {
      await def.render(view, param ? decodeURIComponent(param) : undefined);
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="error-state"><p>页面渲染失败：${U.esc(e.message)}</p></div>`;
    }
  }

  /* 主题 */
  function initTheme() {
    const saved = localStorage.getItem('weread-theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);

    document.getElementById('themeBtn').addEventListener('click', () => {
      const next = U.theme() === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('weread-theme', next);
      Charts.resizeAll();
      route();
    });
  }

  /* 用户信息 */
  async function loadUser() {
    try {
      const u = await API.user();
      const card = document.getElementById('userCard');
      card.querySelector('.user-name').textContent = u.name || '微信读书用户';
      card.querySelector('.user-name').classList.remove('skeleton-text');
      if (u.avatar) {
        const av = card.querySelector('.user-avatar');
        av.classList.remove('skeleton');
        av.style.backgroundImage = `url("${u.avatar}")`;
      }
    } catch (_) {
      const card = document.getElementById('userCard');
      card.querySelector('.user-name').textContent = '未连接';
      card.querySelector('.user-name').classList.remove('skeleton-text');
    }
  }

  /* 刷新当前页 */
  document.getElementById('refreshBtn').addEventListener('click', async () => {
    const btn = document.getElementById('refreshBtn');
    btn.disabled = true;
    API.clearMem();
    API.setForce(true);
    const { name, param } = parse();
    const def = ROUTES[name] || ROUTES.overview;
    Charts.disposeIn(view);
    view.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>正在重新拉取…</p></div>';
    try {
      // forceNext 生效期间的所有请求都会跳过服务端缓存
      await def.render(view, param ? decodeURIComponent(param) : undefined);
      toast('数据已刷新');
    } catch (e) {
      view.innerHTML = `<div class="error-state"><p>刷新失败：${U.esc(e.message)}</p></div>`;
    } finally {
      API.setForce(false);
      btn.disabled = false;
    }
  });

  window.addEventListener('hashchange', route);

  global.App = { toast, route, get current() { return current; } };

  initTheme();
  loadUser();
  route();
})(window);
