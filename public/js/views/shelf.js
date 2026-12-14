/* 我的书架 */
(function (global) {
  'use strict';

  const PAGE_SIZE = 48;
  let state = { items: [], filtered: [], page: 1, q: '', filter: 'all', sort: 'recent' };

  async function render(view) {
    view.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>正在读取书架…</p></div>';

    let raw;
    try {
      raw = await API.shelf();
    } catch (e) {
      view.innerHTML = OverviewView.errorBlock(e);
      return;
    }

    const shelf = U.normalizeShelf(raw);
    state = { items: shelf.items, filtered: shelf.items, page: 1, q: '', filter: 'all', sort: 'recent', shelf };

    view.innerHTML = `
      <div class="section-gap">
        <div class="grid grid-4">
          <div class="card stat tint-brand">
            <span class="stat-label">书架条目总数</span>
            <span class="stat-value">${shelf.total}<span class="stat-unit">个</span></span>
            <span class="stat-foot">电子书 ${shelf.books.length} + 有声书 ${shelf.albums.length}${shelf.hasMp ? ' + 文章收藏 1' : ''}</span>
          </div>
          <div class="card stat tint-green">
            <span class="stat-label">公开阅读</span>
            <span class="stat-value">${shelf.publicCount}<span class="stat-unit">个</span></span>
            <span class="stat-foot">非私密条目</span>
          </div>
          <div class="card stat tint-violet">
            <span class="stat-label">私密阅读</span>
            <span class="stat-value">${shelf.secretCount}<span class="stat-unit">个</span></span>
            <span class="stat-foot">${shelf.hasMp ? '含文章收藏入口' : '仅私密书籍'}</span>
          </div>
          <div class="card stat tint-accent">
            <span class="stat-label">已读完</span>
            <span class="stat-value">${shelf.books.filter((b) => b.finishReading).length}<span class="stat-unit">本</span></span>
            <span class="stat-foot">书架内标记读完</span>
          </div>
        </div>

        <div class="card">
          <div class="card-body">
            <div class="toolbar" style="margin-bottom:0">
              <div class="grow">
                <input class="input" id="shQ" type="search" placeholder="搜索书名或作者…" />
              </div>
              <div class="seg" id="shFilter">
                <button data-f="all" class="active">全部</button>
                <button data-f="book">电子书</button>
                <button data-f="album">有声书</button>
                <button data-f="reading">在读</button>
                <button data-f="done">读完</button>
                <button data-f="secret">私密</button>
              </div>
              <select class="select" id="shSort">
                <option value="recent">最近阅读</option>
                <option value="title">书名</option>
                <option value="author">作者</option>
                <option value="added">更新时间</option>
              </select>
            </div>
          </div>
        </div>

        <div class="flex-between">
          <span class="muted" id="shCount"></span>
          <div id="shPager" style="display:flex;gap:8px;align-items:center"></div>
        </div>

        <div id="shGrid"></div>
      </div>`;

    document.getElementById('shQ').addEventListener('input', U.debounce((e) => {
      state.q = e.target.value.trim().toLowerCase();
      state.page = 1;
      apply();
    }, 200));

    document.getElementById('shFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      document.querySelectorAll('#shFilter button').forEach((b) => b.classList.toggle('active', b === btn));
      state.filter = btn.dataset.f;
      state.page = 1;
      apply();
    });

    document.getElementById('shSort').addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.page = 1;
      apply();
    });

    document.getElementById('shPager').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      state.page = Number(btn.dataset.p);
      paint();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.getElementById('shGrid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-book]');
      if (card && card.dataset.album !== '1') {
        location.hash = '#/book/' + encodeURIComponent(card.dataset.book);
      }
    });

    apply();
  }

  function apply() {
    const { items, q, filter, sort } = state;
    let list = items.filter((b) => {
      if (filter === 'book' && b.kind !== 'book') return false;
      if (filter === 'album' && b.kind !== 'album') return false;
      if (filter === 'done' && !b.finishReading) return false;
      if (filter === 'reading' && (b.finishReading || !b.readUpdateTime)) return false;
      if (filter === 'secret' && !b.secret) return false;
      if (q && !(b.title.toLowerCase().includes(q) || (b.author || '').toLowerCase().includes(q))) return false;
      return true;
    });

    const cmp = {
      recent: (a, b) => (b.readUpdateTime || 0) - (a.readUpdateTime || 0),
      added: (a, b) => (b.updateTime || 0) - (a.updateTime || 0),
      title: (a, b) => a.title.localeCompare(b.title, 'zh-CN'),
      author: (a, b) => (a.author || '').localeCompare(b.author || '', 'zh-CN'),
    }[sort];
    list.sort(cmp);

    state.filtered = list;
    paint();
  }

  function paint() {
    const grid = document.getElementById('shGrid');
    const count = document.getElementById('shCount');
    const pager = document.getElementById('shPager');
    if (!grid) return;

    const total = state.filtered.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * PAGE_SIZE;
    const slice = state.filtered.slice(start, start + PAGE_SIZE);

    count.textContent = total ? `共 ${total} 个条目 · 第 ${state.page}/${pages} 页` : '没有匹配的结果';

    if (!slice.length) {
      grid.innerHTML = `<div class="card"><div class="empty-state">换个筛选条件试试</div></div>`;
    } else {
      grid.innerHTML = `<div class="book-grid">${slice.map(bookCard).join('')}</div>`;
    }

    pager.innerHTML = `
      <button class="btn" data-p="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>上一页</button>
      <span class="muted" style="font-size:12.5px">${state.page} / ${pages}</span>
      <button class="btn" data-p="${state.page + 1}" ${state.page >= pages ? 'disabled' : ''}>下一页</button>`;
  }

  function bookCard(b) {
    const badge = b.finishReading
      ? '<span class="book-badge done">读完</span>'
      : b.kind === 'album'
      ? `<span class="book-badge">有声 · ${b.trackCount || 0} 集</span>`
      : b.secret
      ? '<span class="book-badge">私密</span>'
      : '';
    return `
      <div class="book" data-book="${U.esc(b.id)}" data-album="${b.kind === 'album' ? '1' : '0'}">
        <div class="book-cover-wrap">
          <img class="book-cover" src="${U.cover(b.cover)}" alt="" loading="lazy" onerror="this.src='${U.PLACEHOLDER}'" />
          ${badge}
        </div>
        <div class="book-title">${U.esc(b.title)}</div>
        <div class="book-author">${U.esc(b.author || '—')}${b.readUpdateTime ? ' · ' + U.fmtAgo(b.readUpdateTime) : ''}</div>
      </div>`;
  }

  global.ShelfView = { render };
})(window);
