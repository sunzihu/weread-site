/* 笔记划线 */
(function (global) {
  'use strict';

  let cache = { list: null, detail: {} };

  async function render(view, param) {
    view.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>正在整理笔记本…</p></div>';

    let raw;
    try {
      raw = await API.notebooks();
    } catch (e) {
      view.innerHTML = OverviewView.errorBlock(e);
      return;
    }

    const nb = U.normalizeNotebooks(raw);
    cache.list = nb;

    const totalMarks = nb.books.reduce((s, b) => s + b.noteCount, 0);
    const totalThoughts = nb.books.reduce((s, b) => s + b.reviewCount, 0);
    const totalBookmarks = nb.books.reduce((s, b) => s + b.bookmarkCount, 0);

    view.innerHTML = `
      <div class="section-gap">
        <div class="grid grid-4">
          <div class="card stat tint-brand">
            <span class="stat-label">笔记总数</span>
            <span class="stat-value">${U.fmtNum(nb.totalNoteCount)}<span class="stat-unit">条</span></span>
            <span class="stat-foot">划线 + 想法 + 书签</span>
          </div>
          <div class="card stat tint-accent">
            <span class="stat-label">划线</span>
            <span class="stat-value">${U.fmtNum(totalMarks)}<span class="stat-unit">条</span></span>
            <span class="stat-foot">高亮原文</span>
          </div>
          <div class="card stat tint-green">
            <span class="stat-label">想法 / 点评</span>
            <span class="stat-value">${U.fmtNum(totalThoughts)}<span class="stat-unit">条</span></span>
            <span class="stat-foot">个人内容</span>
          </div>
          <div class="card stat tint-violet">
            <span class="stat-label">书签</span>
            <span class="stat-value">${U.fmtNum(totalBookmarks)}<span class="stat-unit">条</span></span>
            <span class="stat-foot">仅统计数量，接口不支持导出内容</span>
          </div>
        </div>

        <div class="card">
          <div class="card-body">
            <div class="toolbar" style="margin-bottom:0">
              <div class="grow"><input class="input" id="nbQ" type="search" placeholder="搜索有笔记的书…" /></div>
              <select class="select" id="nbSort">
                <option value="total">按笔记数</option>
                <option value="recent">按最近笔记</option>
                <option value="title">按书名</option>
              </select>
              <span class="count" id="nbCount"></span>
            </div>
          </div>
        </div>

        <div id="nbList"></div>
      </div>`;

    const paint = () => {
      const q = document.getElementById('nbQ').value.trim().toLowerCase();
      const sort = document.getElementById('nbSort').value;
      let list = nb.books.filter((b) => !q || b.title.toLowerCase().includes(q) || (b.author || '').toLowerCase().includes(q));
      list = list.slice().sort(
        {
          total: (a, b) => b.total - a.total,
          recent: (a, b) => b.sort - a.sort,
          title: (a, b) => a.title.localeCompare(b.title, 'zh-CN'),
        }[sort]
      );
      document.getElementById('nbCount').textContent = `共 ${list.length} 本书有笔记`;
      const box = document.getElementById('nbList');
      if (!list.length) {
        box.innerHTML = '<div class="card"><div class="empty-state">没有匹配的书</div></div>';
        return;
      }
      box.innerHTML = `<div class="book-grid">${list.map(noteBookCard).join('')}</div>`;
    };

    document.getElementById('nbQ').addEventListener('input', U.debounce(paint, 200));
    document.getElementById('nbSort').addEventListener('change', paint);
    document.getElementById('nbList').addEventListener('click', (e) => {
      const card = e.target.closest('[data-book]');
      if (card) openDetail(card.dataset.book);
    });
    paint();

    // 支持直接访问 #/notes/bookId
    if (param) openDetail(decodeURIComponent(param));
  }

  function noteBookCard(b) {
    return `
      <div class="book" data-book="${U.esc(b.bookId)}">
        <div class="book-cover-wrap">
          <img class="book-cover" src="${U.cover(b.cover)}" alt="" loading="lazy" onerror="this.src='${U.PLACEHOLDER}'" />
          <span class="book-badge">${b.total} 条</span>
        </div>
        <div class="book-title">${U.esc(b.title)}</div>
        <div class="book-author">${U.esc(b.author || '—')}</div>
      </div>`;
  }

  async function openDetail(bookId) {
    const mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div style="min-width:0">
            <div style="font-size:15px;font-weight:650" id="mdTitle">加载中…</div>
            <div class="muted" style="font-size:12px" id="mdSub"></div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="btn" id="mdExport">导出 Markdown</button>
            <button class="modal-close" id="mdClose" aria-label="关闭">✕</button>
          </div>
        </div>
        <div class="modal-body" id="mdBody">
          <div class="loading-state"><div class="spinner"></div><p>正在读取笔记…</p></div>
        </div>
      </div>`;
    document.body.appendChild(mask);

    const close = () => {
      Charts.disposeIn(mask);
      mask.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
    mask.querySelector('#mdClose').addEventListener('click', close);

    let data;
    try {
      data = await API.notes(bookId);
    } catch (e) {
      mask.querySelector('#mdBody').innerHTML = `<div class="error-state"><p>读取失败：${U.esc(e.message)}</p></div>`;
      return;
    }

    const book = data.book || {};
    const meta = cache.list && cache.list.books.find((b) => String(b.bookId) === String(bookId));
    const title = book.title || (meta && meta.title) || '未命名';
    const underlines = U.arr(data.underlines);
    const reviews = U.arr(data.reviews);
    const chapters = U.arr(data.chapters);
    const chapterMap = new Map(chapters.map((c) => [c.chapterUid, c]));

    mask.querySelector('#mdTitle').textContent = title;
    mask.querySelector('#mdSub').textContent =
      `划线 ${underlines.length} 条 · 想法/点评 ${reviews.length} 条` + (meta ? ` · 书签 ${meta.bookmarkCount} 条（不可导出）` : '');

    // 按章节组织
    const groups = new Map();
    const addTo = (uid, item) => {
      const key = uid || 0;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    };

    // 划线与想法通过 range 配对；已配对的想法不再单独成条，避免重复
    const reviewByRange = new Map();
    reviews.forEach((r) => {
      const rv = r.review || {};
      if (rv.range) reviewByRange.set(rv.range, r);
    });
    const paired = new Set();
    underlines.forEach((u) => {
      const hit = reviewByRange.get(u.range);
      if (hit) paired.add(hit);
      addTo(u.chapterUid, { type: 'mark', time: u.createTime || 0, data: u, thought: hit });
    });
    reviews.forEach((r) => {
      if (paired.has(r)) return;
      const rv = r.review || {};
      addTo(rv.chapterUid, { type: 'review', time: rv.createTime || 0, data: r });
    });

    const chapterTitleOf = (uid, items) => {
      const ch = chapterMap.get(uid);
      if (ch && ch.title) return ch.title;
      // 目录缺失时退回想法自带的章节名
      for (const it of items) {
        const rv = it.data && it.data.review;
        const name = rv && (rv.chapterName || rv.chapterTitle);
        if (name) return name;
      }
      return '未归类章节';
    };

    const sortedGroups = Array.from(groups.entries()).sort((a, b) => {
      const ia = chapterMap.get(a[0]);
      const ib = chapterMap.get(b[0]);
      return ((ia && ia.chapterIdx) || 0) - ((ib && ib.chapterIdx) || 0);
    });

    const body = mask.querySelector('#mdBody');
    if (!sortedGroups.length) {
      body.innerHTML = '<div class="empty-state">这本书暂无可导出的笔记内容</div>';
    } else {
      body.innerHTML = sortedGroups
        .map(([uid, items]) => {
          const itemsHtml = items
            .sort((a, b) => a.time - b.time)
            .map((it) => (it.type === 'mark' ? markHtml(it) : reviewHtml(it)))
            .join('');
          return `<div class="note-chapter">${U.esc(chapterTitleOf(uid, items))}</div>${itemsHtml}`;
        })
        .join('');
    }

    mask.querySelector('#mdExport').addEventListener('click', () => {
      const md = buildMarkdown(title, book.author || (meta && meta.author) || '', sortedGroups, chapterTitleOf);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `微信读书笔记-${title}.md`;
      a.click();
      URL.revokeObjectURL(a.href);
      App.toast('已导出 Markdown');
    });
  }

  function markHtml(it) {
    const u = it.data;
    const style = Number(u.colorStyle) || 1;
    const thought = it.thought ? thoughtHtml(it.thought) : '';
    return `<blockquote class="quote mark-style-${style}">${U.esc(u.markText || '')}</blockquote>${thought}`;
  }

  function reviewHtml(it) {
    return thoughtHtml(it.data);
  }

  function thoughtHtml(r) {
    const rv = r.review || {};
    const abstract = rv.abstract ? `<blockquote class="quote mark-style-2" style="margin-bottom:8px">${U.esc(rv.abstract)}</blockquote>` : '';
    const chapter = rv.chapterName || rv.chapterTitle;
    const kind = chapter ? `章节点评 · ${chapter}` : rv.abstract ? '划线想法' : '书评 / 想法';
    return `${abstract}<div class="thought">${U.esc(rv.content || '')}
      <div class="thought-meta">${U.esc(kind)} · ${U.fmtDate(rv.createTime)}${rv.star > 0 ? ' · ' + '★'.repeat(rv.star) : ''}</div></div>`;
  }

  function buildMarkdown(title, author, groups, chapterTitleOf) {
    const lines = [`# ${title}`, '', author ? `> 作者：${author}` : '', '', `导出时间：${new Date().toLocaleString('zh-CN')}`, ''];
    groups.forEach(([uid, items]) => {
      lines.push(`## ${chapterTitleOf(uid, items)}`, '');
      items
        .slice()
        .sort((a, b) => a.time - b.time)
        .forEach((it) => {
          if (it.type === 'mark') {
            lines.push(`> ${(it.data.markText || '').replace(/\n/g, '\n> ')}`, '');
            if (it.thought) lines.push(...thoughtMd(it.thought));
          } else {
            lines.push(...thoughtMd(it.data));
          }
        });
    });
    return lines.join('\n');
  }

  function thoughtMd(r) {
    const rv = r.review || {};
    const out = [];
    if (rv.abstract) out.push(`> ${rv.abstract.replace(/\n/g, '\n> ')}`, '');
    out.push(`**想法**：${rv.content || ''}`, '', `_${U.fmtDate(rv.createTime)}_`, '');
    return out;
  }

  global.NotesView = { render, openDetail };
})(window);
