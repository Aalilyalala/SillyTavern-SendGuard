  function parsePositiveInteger(value) {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const n = Number(String(value).replace(/,/g, '').trim());
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }

  function mountAppearance(root) {
    const d = getHostDocument();
    const section = d.createElement('section');
    section.className = 'thtg-section thtg-appearance';
    section.innerHTML = `<div class="thtg-title">界面外观 <span class="thtg-badge">只改变本插件</span></div>
      <div class="thtg-row"><label>显示模式<select data-appearance-mode><option value="auto">跟随系统</option><option value="light">浅色 · 白天</option><option value="dark">深色 · 夜间</option></select></label></div>
      <div class="thtg-row thtg-color-row"><label>主题色 <input type="color" data-accent aria-label="选择主题色"></label><span data-accent-label></span></div>
      <div class="thtg-swatches" aria-label="常用主题色"></div>
      <div class="thtg-help">选择你喜欢的颜色，按钮、勾选框和重点提示会一起变色。设置会自动保存。</div>`;
    const oldRow = root.querySelector('[data-theme-follow]')?.closest('.thtg-row');
    if (oldRow) oldRow.hidden = true;
    root.querySelector('.inline-drawer-content').prepend(section);
    const mode = section.querySelector('[data-appearance-mode]');
    const color = section.querySelector('[data-accent]');
    const label = section.querySelector('[data-accent-label]');
    mode.value = config.appearanceMode || (config.themeFollowSystem !== false ? 'auto' : 'dark');
    color.value = /^#[0-9a-f]{6}$/i.test(config.accentColor || '') ? config.accentColor : '#7188ff';
    const smoothLabel=d.createElement('label');smoothLabel.className='checkbox_label';
    const smooth=d.createElement('input');smooth.type='checkbox';smooth.checked=config.smoothMode===true;
    const smoothText=d.createElement('span');smoothText.textContent='流畅模式（关闭背景模糊，手机卡顿时建议开启）';
    smoothLabel.append(smooth,smoothText);section.append(smoothLabel);
    smooth.addEventListener('change',()=>{config.smoothMode=smooth.checked;saveConfig();applyGuardTheme();});
    const testLabel=d.createElement('label');testLabel.className='checkbox_label';
    const testToggle=d.createElement('input');testToggle.type='checkbox';testToggle.dataset.testModeToggle='1';testToggle.checked=config.testMode===true;
    const testText=d.createElement('span');testText.textContent='测试模式（只提示，不拦截）';
    testLabel.append(testToggle,testText);section.append(testLabel);
    const testHelp=d.createElement('div');testHelp.className='thtg-help';testHelp.textContent='打开后，插件仍会检查并记录本来会拦截的原因，但请求会继续发送。适合确认规则，不适合需要真正拦截时使用。';section.append(testHelp);
    testToggle.addEventListener('change',()=>{config.testMode=testToggle.checked;saveConfig();setStatus(config.testMode?'测试模式已开启：命中规则只提示，不会拦截':'测试模式已关闭：按规则正常拦截');});

    const sync = () => {
      config.appearanceMode = mode.value; config.themeFollowSystem = mode.value === 'auto';
      config.accentColor = color.value; label.textContent = color.value.toUpperCase();
      saveConfig(); applyGuardTheme();
      for (const button of section.querySelectorAll('[data-swatch]')) button.setAttribute('aria-pressed', String(button.dataset.swatch === color.value));
    };
    mode.addEventListener('change', sync); color.addEventListener('input', sync);
    for (const [hex, name] of [['#7188ff','雾蓝'],['#a78bfa','薰衣草'],['#ec87b5','玫瑰粉'],['#45b99a','薄荷绿'],['#d49a45','暖金'],['#82909f','石墨灰']]) {
      const button = d.createElement('button'); button.type = 'button'; button.className = 'thtg-swatch';
      button.dataset.swatch = hex; button.title = name; button.setAttribute('aria-label', name);
      button.style.setProperty('--swatch', hex);
      button.addEventListener('click', () => { color.value = hex; sync(); });
      section.querySelector('.thtg-swatches').append(button);
    }
    sync();
  }
