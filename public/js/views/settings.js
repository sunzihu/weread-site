/* 设置 */
(function (global) {
  'use strict';

  async function render(view) {
    view.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>检查服务状态…</p></div>';

    let health;
    try {
      health = await API.health();
    } catch (e) {
      view.innerHTML = `<div class="error-state"><p>无法连接本地服务：${U.esc(e.message)}</p></div>`;
      return;
    }

    view.innerHTML = `
      <div class="section-gap">
        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">API Key</h2>
              <div class="card-sub">可直接在下方修改，保存前会先向微信读书验证</div>
            </div>
          </div>
          <div class="card-body">
            <div class="kv-grid" style="margin-bottom:16px">
              <div class="kv"><span class="kv-label">当前状态</span><span class="kv-value" style="font-size:14px">${health.hasKey ? `<span style="color:var(--green)">已配置</span> ${U.esc(health.keyHint)}` : '<span style="color:var(--accent)">未配置</span>'}</span></div>
              <div class="kv"><span class="kv-label">配置来源</span><span class="kv-value" style="font-size:14px">${U.esc(health.keySource || '—')}</span></div>
              <div class="kv"><span class="kv-label">技能版本</span><span class="kv-value" style="font-size:14px">${U.esc(health.skillVersion)}</span></div>
            </div>

            <form class="toolbar" id="setKeyForm" style="margin-bottom:0">
              <div class="grow">
                <input class="input" id="setKeyInput" type="password" placeholder="wrk-xxxxxxxxxxxxxxxx" autocomplete="off" spellcheck="false" />
              </div>
              <button class="btn" type="button" id="setKeyToggle">显示</button>
              <button class="btn btn-primary" type="submit" id="setKeySave">验证并保存</button>
            </form>
            <div id="setKeyMsg" class="muted" style="margin-top:10px;font-size:12.5px;line-height:1.8">
              Key 只会写入本机 <code>.env</code>，页面仅显示脱敏值；保存成功后会自动清空全部缓存（换账号后旧数据必须清掉）。<br/>
              密钥可在 <a href="https://weread.qq.com/r/weread-skills" target="_blank" rel="noopener" style="color:var(--brand)">微信读书技能页</a> 获取。
              ${health.envKeyHint && health.envKeyHint !== health.keyHint ? `<br/><span style="color:var(--accent)">提示：系统环境变量里还有一个 Key（${U.esc(health.envKeyHint)}），本项目以 <code>.env</code> 为准。</span>` : ''}
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><div><h2 class="card-title">数据缓存</h2><div class="card-sub">服务端按接口分别缓存，命中缓存时页面秒开</div></div></div>
          <div class="card-body">
            <p class="muted" style="margin:0 0 14px;font-size:13px">
              书架 / 笔记本 / 阅读统计缓存 1 小时，年度数据 6 小时，书籍详情 30 分钟。<br/>
              顶部「刷新」按钮会跳过缓存重新拉取当前页面数据；下方按钮会清空全部服务端与浏览器缓存。
            </p>
            <button class="btn btn-primary" id="setClear">清空全部缓存</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><div><h2 class="card-title">隐私说明</h2><div class="card-sub">数据只在本机</div></div></div>
          <div class="card-body">
            <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.9;color:var(--text-2)">
              <li>API Key 仅由本地 <code>server.js</code> 读取，不会下发到浏览器，也不会写入前端代码。</li>
              <li>修改 Key 的接口只接受来自本机的请求，其他设备无法调用。</li>
              <li>阅读数据只经由本机 127.0.0.1 服务转发，缓存文件保存在项目内 <code>data/cache/</code>。</li>
              <li>服务只监听 127.0.0.1，局域网内其他设备无法访问。</li>
              <li><code>.env</code> 与 <code>data/cache/</code> 已加入 <code>.gitignore</code>。</li>
            </ul>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><div><h2 class="card-title">启动方式</h2><div class="card-sub">在项目根目录执行</div></div></div>
          <div class="card-body">
            <pre style="margin:0;padding:12px 14px;border-radius:10px;background:var(--bg-sunken);font-size:12.5px;overflow-x:auto"><code>node server.js</code></pre>
            <p class="muted" style="margin:12px 0 0;font-size:12.5px">默认端口 8787，可用环境变量 <code>PORT</code> 修改；Windows 下也可直接双击 <code>start.bat</code>。</p>
          </div>
        </section>
      </div>`;

    /* ---- API Key 修改 ---- */
    const input = document.getElementById('setKeyInput');
    const msg = document.getElementById('setKeyMsg');
    const saveBtn = document.getElementById('setKeySave');
    const toggleBtn = document.getElementById('setKeyToggle');

    toggleBtn.addEventListener('click', () => {
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      toggleBtn.textContent = hidden ? '隐藏' : '显示';
    });

    const showMsg = (text, isError) => {
      msg.innerHTML = `<span style="color:${isError ? 'var(--accent)' : 'var(--green)'}">${U.esc(text)}</span>`;
    };

    document.getElementById('setKeyForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = input.value.trim();
      if (!key) return showMsg('请先输入 API Key', true);
      saveBtn.disabled = true;
      saveBtn.textContent = '验证中…';
      showMsg('正在向微信读书验证该 Key…', false);
      try {
        const r = await API.setKey(key);
        input.value = '';
        input.type = 'password';
        toggleBtn.textContent = '显示';
        App.toast(`Key 已更新为 ${r.keyHint}，清理 ${r.cacheRemoved} 个缓存文件`);
        await render(view);
      } catch (err) {
        showMsg(err.message, true);
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = '验证并保存';
      }
    });

    document.getElementById('setClear').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '清理中…';
      try {
        const r = await API.clearCache();
        App.toast(`已清理 ${r.removed} 个缓存文件`);
      } catch (err) {
        App.toast('清理失败：' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '清空全部缓存';
      }
    });
  }

  global.SettingsView = { render };
})(window);
