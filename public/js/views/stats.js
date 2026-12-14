/* 阅读统计 */
(function (global) {
  'use strict';

  const MODES = [
    { key: 'weekly', label: '本周' },
    { key: 'monthly', label: '本月' },
    { key: 'annually', label: '本年' },
    { key: 'overall', label: '累计' },
  ];

  async function render(view) {
    view.innerHTML = `
      <div class="section-gap">
        <div class="toolbar">
          <div class="seg" id="stSeg">${MODES.map((m, i) => `<button data-mode="${m.key}" class="${i === 1 ? 'active' : ''}">${m.label}</button>`).join('')}</div>
          <span class="count" id="stHint"></span>
        </div>
        <div id="stBody"><div class="loading-state"><div class="spinner"></div><p>加载中…</p></div></div>
      </div>`;

    const seg = document.getElementById('stSeg');
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
      load(btn.dataset.mode);
    });

    await load('monthly');
  }

  async function load(mode) {
    const body = document.getElementById('stBody');
    const hint = document.getElementById('stHint');
    if (!body) return;
    body.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>加载中…</p></div>';

    let d;
    try {
      d = await API.readdata(mode);
    } catch (e) {
      body.innerHTML = OverviewView.errorBlock(e);
      return;
    }

    const total = U.splitDuration(d.totalReadTime);
    const cmp = typeof d.compare === 'number' ? d.compare : null;
    const periodName = { weekly: '本周', monthly: '本月', annually: '本年', overall: '累计' }[mode];
    const readStat = U.arr(d.readStat);
    hint.textContent = mode === 'overall' ? '全部历史数据' : d.baseTime ? '统计起点 ' + U.fmtDate(d.baseTime) : '';

    const longest = U.arr(d.readLongest).map((item) => {
      const b = item.book || {};
      const a = (item.albumInfo && item.albumInfo.albumInfo) || {};
      return {
        id: b.bookId || a.albumId,
        isAlbum: !b.bookId,
        title: b.title || a.name || '未命名',
        author: b.author || a.authorName || '',
        cover: b.cover || a.cover || '',
        readTime: item.readTime || 0,
        tags: U.arr(item.tags),
      };
    });

    const authors = U.arr(d.preferAuthor);
    const publishers = U.arr(d.preferPublisher);
    const cps = U.arr(d.preferCp);
    const hasHour = U.arr(d.preferTime).length > 0;
    const hasCat = U.arr(d.preferCategory).length > 0;

    body.innerHTML = `
      <div class="section-gap">
        <div class="grid grid-4">
          <div class="card stat tint-brand">
            <span class="stat-label">${periodName}阅读时长</span>
            <span class="stat-value">${total.h}<span class="stat-unit">小时</span>${total.m ? total.m + '<span class="stat-unit">分</span>' : ''}</span>
            <span class="stat-foot">${U.fmtNum(d.totalReadTime || 0)} 秒</span>
          </div>
          <div class="card stat tint-accent">
            <span class="stat-label">有效阅读天数</span>
            <span class="stat-value">${U.fmtNum(d.readDays || 0)}<span class="stat-unit">天</span></span>
            <span class="stat-foot">单日满 1 分钟计为有效</span>
          </div>
          <div class="card stat tint-green">
            <span class="stat-label">自然日均时长</span>
            <span class="stat-value">${d.dayAverageReadTime ? Math.round(d.dayAverageReadTime / 60) : '—'}<span class="stat-unit">分钟</span></span>
            <span class="stat-foot">${cmp === null ? '暂无对比' : cmp >= 0
              ? `较上期 <span class="up">↑ ${Math.abs(Math.round(cmp * 100))}%</span>`
              : `较上期 <span class="down">↓ ${Math.abs(Math.round(cmp * 100))}%</span>`}</span>
          </div>
          <div class="card stat tint-violet">
            <span class="stat-label">读过 / 读完 / 笔记</span>
            <span class="stat-value" style="font-size:20px">${U.esc(U.statValue(readStat, '读过') || '—')} · ${U.esc(U.statValue(readStat, '读完') || '—')} · ${U.esc(U.statValue(readStat, '笔记') || '—')}</span>
            <span class="stat-foot">${U.esc(U.statValue(readStat, '阅读') || '')}</span>
          </div>
        </div>

        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">${periodName}阅读时长分布</h2>
              <div class="card-sub">${mode === 'overall' ? '按年分桶' : mode === 'annually' ? '按月分桶' : '按天分桶'}</div>
            </div>
          </div>
          <div class="card-body"><div class="chart chart-lg" id="stLine"></div></div>
        </section>

        <div class="grid grid-2">
          ${hasCat ? `<section class="card">
            <div class="card-head"><div><h2 class="card-title">偏好分类</h2><div class="card-sub">${U.esc(d.preferCategoryWord || '')}</div></div></div>
            <div class="card-body"><div class="chart" id="stCat"></div></div>
          </section>` : ''}
          ${hasHour ? `<section class="card">
            <div class="card-head"><div><h2 class="card-title">阅读时段</h2><div class="card-sub">${U.esc(d.preferTimeWord || '')}</div></div></div>
            <div class="card-body"><div class="chart" id="stHour"></div></div>
          </section>` : ''}
        </div>

        ${longest.length ? `<section class="card">
          <div class="card-head"><div><h2 class="card-title">${periodName}读得最多</h2><div class="card-sub">低于 5 分钟的条目已过滤</div></div></div>
          <div class="card-body">
            ${longest.map((b, i) => OverviewView.bookRow(b, i, true)).join('')}
          </div>
        </section>` : ''}

        <div class="grid grid-2">
          ${authors.length ? `<section class="card">
            <div class="card-head"><div><h2 class="card-title">偏好作者</h2><div class="card-sub">共 ${d.authorCount || authors.length} 位</div></div></div>
            <div class="card-body">
              ${authors.map((a, i) => `
                <div class="row">
                  <span class="row-idx ${i < 3 ? 'top' : ''}">${i + 1}</span>
                  <div class="row-main">
                    <div class="row-title">${U.esc(a.name)}</div>
                    <div class="row-sub">${a.count} 本</div>
                  </div>
                  <span class="row-val">${U.esc(a.readTime || '')}</span>
                </div>`).join('')}
            </div>
          </section>` : ''}

          ${publishers.length || cps.length ? `<section class="card">
            <div class="card-head"><div><h2 class="card-title">出版社与版权方</h2><div class="card-sub">按阅读本数</div></div></div>
            <div class="card-body">
              ${publishers.map((p, i) => `
                <div class="row">
                  <span class="row-idx ${i < 3 ? 'top' : ''}">${i + 1}</span>
                  <div class="row-main"><div class="row-title">${U.esc(p.name)}</div></div>
                  <span class="row-val">${p.count} 本</span>
                </div>`).join('')}
              ${cps.map((c, i) => `
                <div class="row">
                  <span class="row-idx">${publishers.length + i + 1}</span>
                  <div class="row-main"><div class="row-title">${U.esc((c.copyrightInfo && c.copyrightInfo.name) || '—')}</div></div>
                  <span class="row-val">${c.count} 本</span>
                </div>`).join('')}
            </div>
          </section>` : ''}
        </div>

        ${typeof d.readRate === 'number' ? `<section class="card">
          <div class="card-head"><div><h2 class="card-title">文字阅读 vs 听书</h2><div class="card-sub">文字阅读占比 ${d.readRate}%</div></div></div>
          <div class="card-body">
            <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:12px">
              <div class="kv"><span class="kv-label">文字阅读</span><span class="kv-value">${U.fmtDuration(d.wrReadTime)}</span></div>
              <div class="kv"><span class="kv-label">听书 / 有声</span><span class="kv-value">${U.fmtDuration(d.wrListenTime)}</span></div>
            </div>
            <div class="bar"><i style="width:${Math.max(0, Math.min(100, d.readRate))}%"></i></div>
          </div>
        </section>` : ''}
      </div>`;

    // 图表渲染
    const buckets = d.readTimes || {};
    if (Object.keys(buckets).length) {
      Charts.periodLine(document.getElementById('stLine'), buckets, '阅读');
    }
    if (hasCat) Charts.categoryDonut(document.getElementById('stCat'), U.arr(d.preferCategory));
    if (hasHour) Charts.hourBar(document.getElementById('stHour'), U.arr(d.preferTime));

    body.querySelectorAll('[data-book]').forEach((el) => {
      el.addEventListener('click', () => {
        location.hash = '#/book/' + encodeURIComponent(el.dataset.book);
      });
    });
  }

  global.StatsView = { render };
})(window);
