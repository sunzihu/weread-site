/* 书籍详情 */
(function (global) {
  'use strict';

  async function render(view, bookId) {
    view.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>正在读取书籍信息…</p></div>';

    let res, hot, notes;
    try {
      [res, hot, notes] = await Promise.all([
        API.book(bookId),
        API.hot(bookId).catch(() => null),
        API.notes(bookId).catch(() => null),
      ]);
    } catch (e) {
      view.innerHTML = OverviewView.errorBlock(e);
      return;
    }

    const info = res.info || {};
    const progress = (res.progress && res.progress.book) || {};
    const readinfo = res.readinfo || {};
    const detail = readinfo.readDetail || {};
    const daily = U.arr(detail.data);
    const underlines = notes ? U.arr(notes.underlines) : [];
    const reviews = notes ? U.arr(notes.reviews) : [];
    const hotItems = hot ? U.arr(hot.items) : [];

    const title = info.title || (notes && notes.book && notes.book.title) || '未命名';
    const author = info.author || (notes && notes.book && notes.book.author) || '';
    const coverUrl = info.cover || (notes && notes.book && notes.book.cover) || '';
    const readerLink = info.readerLink || progress.readerLink || '';
    const deepLink = info.deepLink || '';

    const pct = typeof progress.progress === 'number' ? progress.progress : readinfo.readingProgress || 0;
    const chapterCount = res.chapterCount || info.lastChapterIdx || 0;

    view.innerHTML = `
      <div class="section-gap">
        <div><a class="btn btn-ghost" href="javascript:history.back()">← 返回</a></div>

        <section class="card">
          <div class="detail-hero">
            <div class="detail-cover">
              <img src="${U.cover(coverUrl)}" alt="" onerror="this.src='${U.PLACEHOLDER}'" />
            </div>
            <div class="detail-info">
              <h2 class="detail-title">${U.esc(title)}</h2>
              <div class="detail-author">${U.esc(author || '作者未知')}${info.translator ? ' · 译者 ' + U.esc(info.translator) : ''}</div>
              <div class="detail-meta">
                ${info.newRating ? `<span class="tag tag-accent">评分 ${(info.newRating / 100).toFixed(1)}</span>` : ''}
                ${info.newRatingCount ? `<span class="tag">${U.fmtNum(info.newRatingCount)} 人评价</span>` : ''}
                ${info.category ? `<span class="tag tag-brand">${U.esc(info.category)}</span>` : ''}
                ${info.format ? `<span class="tag">${U.esc(String(info.format).toUpperCase())}</span>` : ''}
                ${info.publishTime ? `<span class="tag">${U.esc(String(info.publishTime).slice(0, 10))}</span>` : ''}
              </div>
              <div class="detail-intro">${U.esc(info.intro || '暂无简介')}</div>
              <div class="detail-actions">
                ${readerLink ? `<a class="btn btn-primary" href="${U.esc(readerLink)}" target="_blank" rel="noopener">打开阅读</a>` : ''}
                ${deepLink ? `<a class="btn" href="${U.esc(deepLink)}" target="_blank" rel="noopener">查看详情</a>` : ''}
                <button class="btn" id="bkNotes">查看我的笔记</button>
              </div>
            </div>
          </div>
        </section>

        <div class="grid grid-4">
          <div class="card stat tint-brand">
            <span class="stat-label">阅读进度</span>
            <span class="stat-value">${pct}<span class="stat-unit">%</span></span>
            <span class="stat-foot">${progress.isStartReading ? '已开始阅读' : '尚未开始'}</span>
          </div>
          <div class="card stat tint-accent">
            <span class="stat-label">累计阅读时长</span>
            <span class="stat-value" style="font-size:20px">${U.fmtDuration(detail.totalReadingTime || progress.readingTime || 0)}</span>
            <span class="stat-foot">阅读 ${detail.totalReadDay || 0} 天</span>
          </div>
          <div class="card stat tint-green">
            <span class="stat-label">最长单日</span>
            <span class="stat-value" style="font-size:20px">${U.fmtDuration(detail.longestReadingTime || 0)}</span>
            <span class="stat-foot">${U.fmtDate(detail.longestReadingDate)}</span>
          </div>
          <div class="card stat tint-violet">
            <span class="stat-label">我的笔记</span>
            <span class="stat-value">${underlines.length + reviews.length}<span class="stat-unit">条</span></span>
            <span class="stat-foot">划线 ${underlines.length} · 想法 ${reviews.length}</span>
          </div>
        </div>

        ${pct > 0 ? `<section class="card">
          <div class="card-head"><div><h2 class="card-title">阅读进度</h2><div class="card-sub">${progress.chapterIdx ? '第 ' + progress.chapterIdx + ' 章' : ''}${progress.summary ? ' · ' + U.esc(String(progress.summary).slice(0, 24)) : ''}</div></div></div>
          <div class="card-body"><div class="bar"><i style="width:${Math.min(100, pct)}%"></i></div></div>
        </section>` : ''}

        ${daily.length ? `<section class="card">
          <div class="card-head"><div><h2 class="card-title">逐日阅读时长</h2><div class="card-sub">共 ${daily.length} 天有记录</div></div></div>
          <div class="card-body"><div class="chart" id="bkDaily"></div></div>
        </section>` : ''}

        <div class="grid grid-2">
          <section class="card">
            <div class="card-head"><div><h2 class="card-title">阅读时间线</h2><div class="card-sub">起止与连续阅读</div></div></div>
            <div class="card-body">
              <div class="kv-grid">
                <div class="kv"><span class="kv-label">开始阅读</span><span class="kv-value" style="font-size:14px">${U.fmtDate(detail.beginReadingDate || progress.startReadingTime)}</span></div>
                <div class="kv"><span class="kv-label">最近阅读</span><span class="kv-value" style="font-size:14px">${U.fmtDate(detail.lastReadingDate || progress.updateTime)}</span></div>
                <div class="kv"><span class="kv-label">最长连续</span><span class="kv-value" style="font-size:14px">${detail.continueReadDays || 0} 天</span></div>
                <div class="kv"><span class="kv-label">日均时长</span><span class="kv-value" style="font-size:14px">${U.fmtDuration(detail.avgReadingTime || 0)}</span></div>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h2 class="card-title">书籍信息</h2><div class="card-sub">来自微信读书</div></div></div>
            <div class="card-body">
              <div class="kv-grid">
                <div class="kv"><span class="kv-label">书籍 ID</span><span class="kv-value" style="font-size:13px">${U.esc(bookId)}</span></div>
                <div class="kv"><span class="kv-label">总章节数</span><span class="kv-value" style="font-size:14px">${chapterCount || '—'}</span></div>
                <div class="kv"><span class="kv-label">出版社</span><span class="kv-value" style="font-size:13px">${U.esc(info.publisher || '—')}</span></div>
                <div class="kv"><span class="kv-label">ISBN</span><span class="kv-value" style="font-size:13px">${U.esc(info.isbn || '—')}</span></div>
              </div>
            </div>
          </section>
        </div>

        ${hotItems.length ? `<section class="card">
          <div class="card-head"><div><h2 class="card-title">全书热门划线</h2><div class="card-sub">按划线人数排序，最多 20 条</div></div></div>
          <div class="card-body">
            ${hotItems.map((h) => `
              <blockquote class="quote">${U.esc(h.markText || '')}
                <div class="thought-meta">${U.fmtNum(h.totalCount)} 人划线</div>
              </blockquote>`).join('')}
          </div>
        </section>` : ''}
      </div>`;

    if (daily.length) Charts.dailyBars(document.getElementById('bkDaily'), daily);
    document.getElementById('bkNotes').addEventListener('click', () => NotesView.openDetail(bookId));
  }

  global.BookView = { render };
})(window);
