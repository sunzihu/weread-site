/* 找书 */
(function (global) {
  'use strict';

  const SCOPES = [
    { v: 10, label: '电子书' },
    { v: 0, label: '全部' },
    { v: 16, label: '作者' },
    { v: 14, label: '书单' },
  ];

  async function render(view, param) {
    view.innerHTML = `
      <div class="section-gap">
        <div class="card">
          <div class="card-body">
            <form class="toolbar" id="srForm" style="margin-bottom:0">
              <div class="grow"><input class="input" id="srQ" type="search" placeholder="搜索书名、作者…" autocomplete="off" /></div>
              <div class="seg" id="srScope">${SCOPES.map((s, i) => `<button type="button" data-v="${s.v}" class="${i === 0 ? 'active' : ''}">${s.label}</button>`).join('')}</div>
              <button class="btn btn-primary" type="submit">搜索</button>
            </form>
          </div>
        </div>
        <div id="srBody"><div class="empty-state"><p>输入关键词开始搜索</p></div></div>
      </div>`;

    let scope = 10;
    document.getElementById('srScope').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      document.querySelectorAll('#srScope button').forEach((b) => b.classList.toggle('active', b === btn));
      scope = Number(btn.dataset.v);
      if (document.getElementById('srQ').value.trim()) doSearch();
    });

    document.getElementById('srForm').addEventListener('submit', (e) => {
      e.preventDefault();
      doSearch();
    });

    // 支持直接访问 #/search/关键词
    if (param) {
      document.getElementById('srQ').value = decodeURIComponent(param);
      doSearch();
    }

    async function doSearch() {
      const q = document.getElementById('srQ').value.trim();
      const body = document.getElementById('srBody');
      if (!q) return;
      // replaceState 不触发 hashchange，避免整页重渲染
      history.replaceState(null, '', '#/search/' + encodeURIComponent(q));
      body.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>搜索中…</p></div>';
      try {
        const data = await API.search(q, scope);
        const groups = U.arr(data.results);
        const books = [];
        groups.forEach((g) => {
          U.arr(g.books).forEach((item) => {
            const b = item.bookInfo || item;
            if (!b || !b.bookId) return;
            books.push({
              bookId: b.bookId,
              title: b.title || '未命名',
              author: b.author || '',
              cover: b.cover || '',
              rating: b.newRating ? (b.newRating / 100).toFixed(1) : '',
              ratingCount: b.newRatingCount || 0,
              ratingTitle: (b.newRatingDetail && b.newRatingDetail.title) || '',
              readingCount: item.readingCount || 0,
              readerLink: b.readerLink || '',
              deepLink: b.deepLink || '',
              intro: b.intro || '',
            });
          });
        });

        if (!books.length) {
          body.innerHTML = '<div class="card"><div class="empty-state">没有找到相关书籍</div></div>';
          return;
        }

        body.innerHTML = `
          <div class="muted" style="font-size:12.5px;margin-bottom:12px">找到 ${books.length} 个结果</div>
          <div class="card"><div class="card-body">
            ${books.map((b) => `
              <div class="row" data-book="${U.esc(b.bookId)}" style="cursor:pointer;align-items:flex-start">
                <img class="row-cover" src="${U.cover(b.cover)}" alt="" loading="lazy" onerror="this.src='${U.PLACEHOLDER}'" style="width:46px;height:62px;flex:0 0 46px" />
                <div class="row-main">
                  <div class="row-title">${U.esc(b.title)}</div>
                  <div class="row-sub">${U.esc(b.author || '—')}</div>
                  <div class="row-sub" style="white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:4px">${U.esc(b.intro || '')}</div>
                </div>
                <div class="row-val text-right">
                  ${b.rating ? `<div style="font-weight:650;color:var(--accent)">${U.esc(b.rating)}</div><div class="muted" style="font-size:11.5px">${U.esc(b.ratingTitle || '')}</div>` : ''}
                  ${b.readingCount ? `<div class="muted" style="font-size:11.5px;margin-top:4px">${U.fmtNum(b.readingCount)} 人在读</div>` : ''}
                </div>
              </div>`).join('')}
          </div></div>`;

        body.querySelectorAll('[data-book]').forEach((el) => {
          el.addEventListener('click', () => {
            location.hash = '#/book/' + encodeURIComponent(el.dataset.book);
          });
        });
      } catch (e) {
        body.innerHTML = `<div class="card"><div class="error-state"><p>搜索失败：${U.esc(e.message)}</p></div></div>`;
      }
    }
  }

  global.SearchView = { render };
})(window);
