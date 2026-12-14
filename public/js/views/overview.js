/* 总览 */
(function (global) {
  'use strict';

  async function render(view) {
    view.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>正在汇总阅读数据…</p></div>';

    let overall, yearsData, shelfRaw, nbRaw;
    try {
      [overall, yearsData, shelfRaw, nbRaw] = await Promise.all([
        API.readdata('overall'),
        API.years(),
        API.shelf(),
        API.notebooks(),
      ]);
    } catch (e) {
      view.innerHTML = errorBlock(e);
      return;
    }

    const shelf = U.normalizeShelf(shelfRaw);
    const nb = U.normalizeNotebooks(nbRaw);
    const years = U.arr(yearsData.years);
    const curYear = years.length ? years[years.length - 1] : null;
    const total = U.splitDuration(overall.totalReadTime);
    const thisYear = curYear ? U.splitDuration(curYear.totalReadTime) : { h: 0, m: 0 };

    // 最近在读：按 readUpdateTime 倒序
    const recent = shelf.items
      .filter((b) => b.readUpdateTime)
      .sort((a, b) => b.readUpdateTime - a.readUpdateTime)
      .slice(0, 8);

    // 读得最多的书（总计）
    const longest = U.arr(overall.readLongest).slice(0, 8).map((item) => {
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
        readerLink: b.readerLink || '',
      };
    });

    const medals = U.arr(overall.medals).slice(0, 12);

    view.innerHTML = `
      <div class="section-gap">
        <div class="grid grid-4">
          <div class="card stat tint-brand">
            <span class="stat-label">累计阅读时长</span>
            <span class="stat-value">${total.h}<span class="stat-unit">小时</span>${total.m ? total.m + '<span class="stat-unit">分</span>' : ''}</span>
            <span class="stat-foot">共 ${U.fmtNum(overall.readDays)} 天有阅读记录</span>
          </div>
          <div class="card stat tint-accent">
            <span class="stat-label">${curYear ? curYear.year : '本'} 年至今</span>
            <span class="stat-value">${thisYear.h}<span class="stat-unit">小时</span>${thisYear.m ? thisYear.m + '<span class="stat-unit">分</span>' : ''}</span>
            <span class="stat-foot">${curYear ? curYear.readDays + ' 天在读' : '—'}</span>
          </div>
          <div class="card stat tint-green">
            <span class="stat-label">读过 / 读完</span>
            <span class="stat-value">${U.esc(U.statValue(overall.readStat, '读过') || '—')}<span class="stat-unit">/</span>${U.esc(U.statValue(overall.readStat, '读完') || '—')}</span>
            <span class="stat-foot">书架现有 ${shelf.total} 个条目</span>
          </div>
          <div class="card stat tint-violet">
            <span class="stat-label">笔记划线</span>
            <span class="stat-value">${U.fmtNum(nb.totalNoteCount)}<span class="stat-unit">条</span></span>
            <span class="stat-foot">分布在 ${U.fmtNum(nb.totalBookCount)} 本书中</span>
          </div>
        </div>

        <div class="grid grid-2-1">
          <section class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">历年阅读时长</h2>
                <div class="card-sub">按自然年统计，单位小时</div>
              </div>
              <a class="btn btn-ghost" href="#/stats">查看详情</a>
            </div>
            <div class="card-body"><div class="chart" id="ovYears"></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">阅读时段偏好</h2>
                <div class="card-sub">${U.esc(overall.preferTimeWord || '全天分布')}</div>
              </div>
            </div>
            <div class="card-body"><div class="chart" id="ovHours"></div></div>
          </section>
        </div>

        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">${curYear ? curYear.year : ''} 年阅读日历</h2>
              <div class="card-sub">颜色越深代表当天读得越久</div>
            </div>
            <div class="seg" id="ovYearSeg"></div>
          </div>
          <div class="card-body"><div class="chart" id="ovHeat"></div></div>
        </section>

        <div class="grid grid-2-1" style="align-items:start">
          <section class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">偏好分类</h2>
                <div class="card-sub">${U.esc(overall.preferCategoryWord || '')}</div>
              </div>
            </div>
            <div class="card-body"><div class="chart" id="ovCat"></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">阅读勋章</h2>
                <div class="card-sub">共 ${U.arr(overall.medals).length} 枚，展示前 ${Math.min(8, U.arr(overall.medals).length)} 枚</div>
              </div>
            </div>
            <div class="card-body">
              <div style="display:flex;flex-direction:column;gap:8px">
                ${medals.slice(0, 8).map(medalCard).join('') || empty('暂无勋章')}
              </div>
            </div>
          </section>
        </div>

        <div class="grid grid-2">
          <section class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">最近在读</h2>
                <div class="card-sub">按最近阅读时间排序</div>
              </div>
              <a class="btn btn-ghost" href="#/shelf">全部书架</a>
            </div>
            <div class="card-body">
              ${recent.map((b, i) => bookRow(b, i)).join('') || empty('书架还没有阅读记录')}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">读得最多的书</h2>
                <div class="card-sub">全部历史累计时长</div>
              </div>
            </div>
            <div class="card-body">
              ${longest.map((b, i) => bookRow(b, i, true)).join('') || empty('暂无数据')}
            </div>
          </section>
        </div>
      </div>
    `;

    // 图表
    Charts.yearlyTrend(document.getElementById('ovYears'), years);
    if (U.arr(overall.preferTime).length) {
      Charts.hourBar(document.getElementById('ovHours'), overall.preferTime);
    }
    Charts.categoryDonut(document.getElementById('ovCat'), U.arr(overall.preferCategory));

    // 年份切换热力图
    const seg = document.getElementById('ovYearSeg');
    const heatYears = years.filter((y) => Object.keys(y.dailyReadTimes || {}).length);
    const drawHeat = (y) => {
      const target = years.find((x) => x.year === y);
      if (!target) return;
      Charts.calendarHeat(document.getElementById('ovHeat'), y, target.dailyReadTimes || {});
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.y) === y));
    };
    seg.innerHTML = heatYears
      .slice(-4)
      .map((y) => `<button data-y="${y.year}">${y.year}</button>`)
      .join('');
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn) drawHeat(Number(btn.dataset.y));
    });
    if (heatYears.length) drawHeat(heatYears[heatYears.length - 1].year);

    // 行点击跳书籍详情
    view.querySelectorAll('[data-book]').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.album === '1') return;
        location.hash = '#/book/' + encodeURIComponent(el.dataset.book);
      });
    });
  }

  function bookRow(b, i, showTime) {
    const clickable = b.kind !== 'album' && !b.isAlbum && b.id;
    return `
      <div class="row" ${clickable ? `data-book="${U.esc(b.id)}" style="cursor:pointer"` : ''}>
        <span class="row-idx ${i < 3 ? 'top' : ''}">${i + 1}</span>
        <img class="row-cover" src="${U.cover(b.cover)}" alt="" loading="lazy" onerror="this.src='${U.PLACEHOLDER}'" />
        <div class="row-main">
          <div class="row-title">${U.esc(b.title)}</div>
          <div class="row-sub">${U.esc(b.author || '—')}${b.tags && b.tags.length ? ' · ' + U.esc(b.tags.join(' / ')) : ''}</div>
        </div>
        <span class="row-val">${showTime ? U.fmtDuration(b.readTime) : U.fmtAgo(b.readUpdateTime) || '—'}</span>
      </div>`;
  }

  function medalCard(m) {
    return `
      <div style="display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:10px;background:var(--bg-sunken)">
        <div style="width:38px;height:38px;flex:0 0 38px;border-radius:10px;background:linear-gradient(135deg,var(--brand),var(--violet));color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;line-height:1.1;text-align:center">
          ${U.esc((m.renderItem || '').replace(/\s*\/\s*/g, '<br/>') || '勋章')}
        </div>
        <div style="min-width:0">
          <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${U.esc(m.displayText || m.name)}</div>
          <div style="font-size:11.5px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${U.esc(m.hint || '')}</div>
        </div>
      </div>`;
  }

  function empty(msg) {
    return `<div style="padding:28px 0;text-align:center;color:var(--text-3);font-size:13px">${U.esc(msg)}</div>`;
  }

  function errorBlock(e) {
    return `<div class="error-state"><p>数据读取失败：${U.esc(e.message)}</p>
      <p class="muted" style="font-size:12px">若提示未配置 Key，请到「设置」页查看配置方式。</p></div>`;
  }

  global.OverviewView = { render, bookRow, empty, errorBlock };
})(window);
