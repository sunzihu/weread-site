/* ECharts 封装 */
(function (global) {
  'use strict';

  const instances = new Map();

  function base() {
    const p = U.palette();
    return {
      textStyle: { fontFamily: '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif' },
      tooltip: {
        backgroundColor: U.theme() === 'dark' ? '#1e2530' : '#ffffff',
        borderColor: p.grid,
        borderWidth: 1,
        textStyle: { color: p.text, fontSize: 12.5 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(16,24,40,.14); border-radius: 10px; padding: 8px 12px;',
      },
    };
  }

  /** 在容器上渲染图表；重复调用会复用实例 */
  function render(el, option) {
    if (!el || !global.echarts) return null;
    let chart = instances.get(el);
    if (!chart) {
      chart = global.echarts.init(el, null, { renderer: 'canvas' });
      instances.set(el, chart);
    }
    chart.setOption(Object.assign({}, base(), option), true);
    return chart;
  }

  function resizeAll() {
    instances.forEach((c) => c && c.resize());
  }

  function disposeIn(root) {
    if (!root) return;
    instances.forEach((chart, el) => {
      if (root.contains(el)) {
        chart.dispose();
        instances.delete(el);
      }
    });
  }

  window.addEventListener('resize', U.debounce(resizeAll, 150));

  /* ---------- 常用图表 ---------- */

  /** 柱状/折线：历年阅读时长（小时） */
  function yearlyTrend(el, years) {
    const p = U.palette();
    const data = years.map((y) => ({ name: String(y.year), value: U.toHours(y.totalReadTime) }));
    return render(el, {
      grid: { left: 44, right: 16, top: 34, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const d = params[0];
          const y = years[d.dataIndex];
          return (
            '<b>' + d.name + ' 年</b><br/>阅读时长：' +
            U.fmtDuration(y.totalReadTime) + '<br/>阅读天数：' + y.readDays + ' 天'
          );
        },
      },
      xAxis: {
        type: 'category',
        data: data.map((d) => d.name),
        axisLine: { lineStyle: { color: p.grid } },
        axisLabel: { color: p.muted, fontSize: 12 },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: '小时',
        nameTextStyle: { color: p.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: p.grid, type: 'dashed' } },
        axisLabel: { color: p.muted, fontSize: 12 },
      },
      series: [
        {
          type: 'bar',
          data: data.map((d) => d.value),
          barMaxWidth: 34,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: new global.echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: p.brand },
              { offset: 1, color: p.violet },
            ]),
          },
          emphasis: { itemStyle: { color: p.accent } },
        },
      ],
    });
  }

  /** 折线：周期内阅读时长 */
  function periodLine(el, buckets, label) {
    const p = U.palette();
    const keys = Object.keys(buckets).sort((a, b) => Number(a) - Number(b));
    const labels = keys.map((k) => U.fmtDate(Number(k)).slice(5));
    const values = keys.map((k) => U.toHours(buckets[k]));
    return render(el, {
      grid: { left: 44, right: 16, top: 34, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        formatter: (params) => {
          const i = params[0].dataIndex;
          return '<b>' + U.fmtDate(Number(keys[i])) + '</b><br/>' + (label || '阅读') + '：' + U.fmtDuration(buckets[keys[i]]);
        },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: p.grid } },
        axisLabel: { color: p.muted, fontSize: 11.5 },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: '小时',
        nameTextStyle: { color: p.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: p.grid, type: 'dashed' } },
        axisLabel: { color: p.muted, fontSize: 12 },
      },
      series: [
        {
          type: 'line',
          smooth: 0.35,
          data: values,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2.5, color: p.brand },
          itemStyle: { color: p.brand, borderWidth: 2, borderColor: U.theme() === 'dark' ? '#171c24' : '#fff' },
          areaStyle: {
            color: new global.echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: p.brand + '44' },
              { offset: 1, color: p.brand + '00' },
            ]),
          },
        },
      ],
    });
  }

  /** 环形：分类偏好 */
  function categoryDonut(el, categories) {
    const p = U.palette();
    const data = categories
      .filter((c) => (c.readingTime || 0) > 0)
      .map((c) => ({ name: c.categoryTitle, value: U.toHours(c.readingTime) }));
    return render(el, {
      color: p.series,
      tooltip: {
        trigger: 'item',
        formatter: (d) => '<b>' + d.name + '</b><br/>' + d.value + ' 小时（' + d.percent + '%）',
      },
      legend: {
        type: 'scroll',
        orient: 'vertical',
        right: 0,
        top: 'middle',
        itemWidth: 9,
        itemHeight: 9,
        icon: 'circle',
        textStyle: { color: p.sub, fontSize: 12 },
      },
      series: [
        {
          type: 'pie',
          radius: ['58%', '80%'],
          center: ['32%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 5, borderColor: U.theme() === 'dark' ? '#171c24' : '#fff', borderWidth: 2 },
          label: { show: false },
          data,
        },
      ],
    });
  }

  /** 雷达/极坐标：24 小时阅读时段（数据从 6 点开始） */
  function hourBar(el, preferTime) {
    const p = U.palette();
    const hours = preferTime.map((_, i) => (i + 6) % 24);
    return render(el, {
      grid: { left: 40, right: 14, top: 32, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const i = params[0].dataIndex;
          return '<b>' + hours[i] + ':00 - ' + ((hours[i] + 1) % 24) + ':00</b><br/>阅读：' + U.fmtDuration(preferTime[i]);
        },
      },
      xAxis: {
        type: 'category',
        data: hours.map((h) => h + '时'),
        axisLine: { lineStyle: { color: p.grid } },
        axisLabel: { color: p.muted, fontSize: 11, interval: 1 },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: '小时',
        nameTextStyle: { color: p.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: p.grid, type: 'dashed' } },
        axisLabel: { color: p.muted, fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: preferTime.map((s) => U.toHours(s)),
          barMaxWidth: 18,
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color: (params) => {
              const h = hours[params.dataIndex];
              if (h >= 22 || h < 6) return p.violet;
              if (h >= 6 && h < 12) return p.accent;
              if (h >= 12 && h < 18) return p.brand;
              return p.green;
            },
          },
        },
      ],
    });
  }

  /** 横向条：排行 */
  function rankBar(el, items) {
    const p = U.palette();
    const names = items.map((i) => i.name);
    const values = items.map((i) => U.toHours(i.value));
    return render(el, {
      grid: { left: 8, right: 44, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const i = params[0].dataIndex;
          return '<b>' + U.esc(names[i]) + '</b><br/>' + U.fmtDuration(items[i].value);
        },
      },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: p.grid, type: 'dashed' } }, axisLabel: { color: p.muted, fontSize: 11 } },
      yAxis: {
        type: 'category',
        inverse: true,
        data: names.map((n) => (n.length > 12 ? n.slice(0, 12) + '…' : n)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: p.sub, fontSize: 12 },
      },
      series: [
        {
          type: 'bar',
          data: values,
          barMaxWidth: 16,
          itemStyle: { borderRadius: [0, 5, 5, 0], color: p.brand },
          label: { show: true, position: 'right', color: p.muted, fontSize: 11, formatter: '{c}h' },
        },
      ],
    });
  }

  /** 日历热力图：全年每日阅读（格子按容器宽度自适应，保持正方形） */
  function calendarHeat(el, year, daily) {
    const p = U.palette();
    const dark = U.theme() === 'dark';
    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);
    const data = Object.keys(daily)
      .map((k) => [U.fmtDate(Number(k)), U.toHours(daily[k])])
      .filter((d) => d[0].startsWith(String(year)));
    const max = Math.max(1, ...data.map((d) => d[1]));
    const colors = dark
      ? ['#1e2530', '#1f3a6b', '#2a5cab', '#4a82e8', '#8db4ff']
      : ['#eef0f4', '#cfe0fd', '#9cbcfb', '#5b93ff', '#2f6fed'];

    // 按容器宽度算格子尺寸，53 周一行，避免上下留白
    const LEFT = 34;
    const RIGHT = 12;
    const TOP = 26;
    const BOTTOM = 44;
    const w = (el && el.clientWidth) || 720;
    const cell = Math.max(8, Math.floor((w - LEFT - RIGHT) / 53));
    if (el) el.style.height = TOP + BOTTOM + cell * 7 + 'px';

    return render(el, {
      tooltip: {
        formatter: (d) => '<b>' + d.value[0] + '</b><br/>阅读：' + U.fmtDuration(d.value[1] * 3600),
      },
      calendar: {
        top: TOP,
        left: LEFT,
        right: RIGHT,
        bottom: BOTTOM,
        cellSize: [cell, cell],
        range: [start, end],
        splitLine: { show: false },
        itemStyle: { borderWidth: 2, borderColor: dark ? '#171c24' : '#ffffff', borderRadius: 3 },
        yearLabel: { show: false },
        monthLabel: { color: p.muted, fontSize: 11, nameMap: 'cn' },
        dayLabel: { color: p.muted, fontSize: 10, nameMap: ['日', '一', '二', '三', '四', '五', '六'] },
      },
      visualMap: {
        min: 0,
        max: Math.max(1, Math.round(max)),
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        itemWidth: 11,
        itemHeight: 90,
        text: ['多', '少'],
        textStyle: { color: p.muted, fontSize: 11 },
        inRange: { color: colors },
      },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }],
    });
  }

  /** 柱状：单本书逐日阅读时长 */
  function dailyBars(el, data) {
    const p = U.palette();
    const items = U.arr(data).map((d) => ({ date: U.fmtDate(d.readDate), sec: d.readTime }));
    return render(el, {
      grid: { left: 44, right: 14, top: 32, bottom: 30 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const i = params[0].dataIndex;
          return '<b>' + items[i].date + '</b><br/>阅读：' + U.fmtDuration(items[i].sec);
        },
      },
      xAxis: {
        type: 'category',
        data: items.map((i) => i.date.slice(5)),
        axisLine: { lineStyle: { color: p.grid } },
        axisLabel: { color: p.muted, fontSize: 11 },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        name: '小时',
        nameTextStyle: { color: p.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: p.grid, type: 'dashed' } },
        axisLabel: { color: p.muted, fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          data: items.map((i) => U.toHours(i.sec)),
          barMaxWidth: 22,
          itemStyle: { borderRadius: [4, 4, 0, 0], color: p.brand },
        },
      ],
    });
  }

  global.Charts = {
    render,
    resizeAll,
    disposeIn,
    yearlyTrend,
    periodLine,
    categoryDonut,
    hourBar,
    rankBar,
    calendarHeat,
    dailyBars,
  };
})(window);
