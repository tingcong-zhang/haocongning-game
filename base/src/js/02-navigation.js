// 规则与练习共用一份目录。只有练习页把它挂在三栏布局内。
// 先还原浮窗，再移动共享播放器，避免把它放回已经隐藏的容器。
function mountView(next) {
  const practice = next === 'arena';
  const arena = $('#arena'),
    outline = $('#outline');
  practiceUI.closePip();
  if (practice) {
    if (outline.parentNode !== arena) arena.prepend(outline);
  } else if (outline.parentNode === arena) {
    arena.before(outline);
  }
  arena.hidden = !practice;
  outline.hidden = next !== 'outline' && !practice;
  practiceUI.dockPlayer(next === 'master');
  if (!practice && next !== 'master') $('#practice-video').pause();
}
function showMode(next) {
  mode = next;
  const read = mode === 'read';
  document.body.dataset.view = next;
  mountView(next);
  adminBar();
  document.body.classList.remove('picking-text');
  $('#pick-message')?.remove();
  $('#cases').hidden = $('#choose').hidden = !read;
  if (!read) {
    v.pause();
    goAfter = null;
  }
  outlineUI.open();
  stopAt = null;
  directory.hidden = !read;
  $('#cases').classList.toggle('compare', read);
  $('.tools span').textContent = read ? '分段回放' : '按原稿分段，点击回放并查看写法';
  pane.classList.toggle('reading', read);
  for (const b of $('#tabs').children) {
    const active = b.dataset.go === mode;
    b.classList.toggle('on', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  [...$('#choose').children].forEach((b, j) => {
    b.classList.toggle('on', ci === j);
    b.setAttribute('aria-pressed', String(ci === j));
  });
  if (read) {
    g = -1;
    k = shot = 0;
    beat = -1;
    backStack = [];
    buildDirectory();
    $('#stage').classList.remove('zoom');
    $('#stage').classList.toggle('zoom', !!ci);
    $('.toggleCrop').hidden = !ci;
    $('.toggleCrop').textContent = '显示原画幅';
    $('.tools').insertBefore($('.toggleCrop'), $('.tools button[data-go="all"]'));
    pane.innerHTML =
      '<div class="hrow"><h2>' +
      c.title +
      ' · 人工标注原文</h2><button class="copy" data-go="copy"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="6" y="6" width="11" height="12" rx="2"/><path d="M3 14V4Q3 2 5 2H14"/></svg><span aria-live="polite">复制原文</span></button></div>' +
      '<div class="source-scroll" tabindex="0" aria-label="人工标注原文"><p class="notice"><strong>格式必须准确</strong><b class="t-title">蓝色一级标题</b>以「#」和一个半角空格开头，英文大小写须与原文一致。<b class="t-who">紫色主体</b>和<b class="t-where">绿色场景</b>的定义各自另起一段，名称和编号放在半角尖括号内，后接全角冒号「：」。正文引用时沿用编号，不加冒号。</p>' +
      '<pre class="raw">' +
      colorText(source.text, true) +
      '</pre></div>';
  }
  if (read) setupNames();
  studio.route();

  if (mode === 'master') masterUI.renderHomework();
  if (mode === 'arena') practiceUI.layout();
  window.scrollTo(0, 0);
}
