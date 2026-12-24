function caretBox(el, position) {
  const mirror = el.previousElementSibling,
    walk = document.createTreeWalker(mirror, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walk.nextNode())) {
    if (position <= node.length) {
      const range = new Range();
      range.setStart(node, position);
      range.collapse(true);
      const box = range.getBoundingClientRect();
      if (box.height) return box;
    }
    position -= node.length;
  }
  return el.getBoundingClientRect();
}
function quickInsert(api) {
  const dock = $('#subjects'),
    menu = $('#completions'),
    note = $('#subject-note');
  let tags = [],
    pending = null,
    selection = null,
    focusedTag = '',
    cursor = 0,
    cache = '';
  function hide() {
    menu.hidden = true;
    selection = null;
  }
  function insert(text) {
    const el = api.target();
    if (!el) return;
    hide();
    el.focus({ preventScroll: true });
    el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
    api.change(el);
    const r = caretBox(el, el.selectionStart),
      p = $('#paper'),
      rect = p.getBoundingClientRect();
    if (r.top < rect.top || r.bottom > rect.bottom) p.scrollTop += r.top - rect.top - 60;
  }
  function refresh() {
    const sections = api.sections();
    const section =
      sections.find((s) => /Subject\s+and\s+Scene|主体与场景/i.test(s.title)) || sections[1] || sections[0];
    tags = [
      ...new Set(
        Array.from(
          section.text.matchAll(/<\s*(Subject|Scene)\s*(\d+)\s*>/gi),
          (m) => '<' + (m[1].toLowerCase() === 'scene' ? 'Scene' : 'Subject') + m[2] + '>',
        ),
      ),
    ];
    const state = JSON.stringify([tags, api.notes()]);
    if (state === cache) return;
    cache = state;
    dock.replaceChildren();
    if (!tags.length) {
      const hint = document.createElement('p');
      hint.textContent = '在「主体与场景」输入 <Subject1> 或 <Scene1>，这里会生成快捷按钮。';
      dock.append(hint);
    }
    for (const tag of tags) {
      const b = document.createElement('button');
      b.className = tag.startsWith('<Scene') ? 'scene-key' : 'subject-key';
      b.textContent = tag;
      b.title = '单击插入，双击修改备注';
      if (api.notes()[tag]) {
        const m = document.createElement('small');
        m.textContent = api.notes()[tag];
        b.append(m);
      }
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = (e) => {
        if (e.detail > 1) {
          clearTimeout(pending?.timer);
          pending = null;
          return;
        }
        if (!e.detail) return insert(tag);
        flush();
        pending = { tag, timer: setTimeout(flush, 350) };
      };
      b.ondblclick = () => {
        clearTimeout(pending?.timer);
        pending = null;
        focusedTag = tag;
        note.value = api.notes()[tag] || '';
        $('#note-dialog h2').textContent = tag + ' 备注';
        $('#note-dialog').showModal();
        note.select();
      };
      dock.append(b);
    }
  }
  function flush() {
    if (!pending) return;
    const { tag, timer } = pending;
    pending = null;
    clearTimeout(timer);
    if (mode === 'arena') insert(tag);
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!dock.contains(e.target)) flush();
    },
    true,
  );
  document.addEventListener('keydown', flush, true);
  $('#note-form').onsubmit = (e) => {
    e.preventDefault();
    api.notes()[focusedTag] = note.value.trim();
    api.save();
    refresh();
    $('#note-dialog').close();
  };
  function complete(text, more) {
    if (!selection) return;
    const { el, start, end } = selection;
    hide();
    el.setRangeText(text, start, end, 'end');
    el.focus({ preventScroll: true });
    api.change(el);
    if (more) suggest(el);
  }
  function suggest(el) {
    hide();
    if (document.activeElement !== el || el.selectionStart !== el.selectionEnd) return;
    const end = el.selectionStart,
      m = el.value.slice(Math.max(0, end - 32), end).match(/<([a-z]*)(\d*)$/i);
    if (!m) return;
    const list = ['Subject', 'Scene'].filter((x) => x.toLowerCase().startsWith(m[1].toLowerCase()));
    if (!list.length) return;
    const start = end - m[0].length,
      tail = el.value.slice(end).match(/^[a-zA-Z]*\d*>/);
    selection = { el, start, end: end + (tail?.[0].length || 0) };
    menu.replaceChildren();
    cursor = 0;
    const add = (title, val, more = false) => {
      const b = document.createElement('button');
      b.textContent = title;
      b.onclick = () => complete(val, more);
      menu.append(b);
    };
    if (list.length > 1) {
      for (const type of list) add('<' + type + '…>', '<' + type, true);
    } else {
      const type = list[0];
      if (!m[2] && m[1] !== type) add('<' + type + '…>', '<' + type, true);
      const nums = [
        ...new Set([
          1,
          2,
          3,
          4,
          5,
          ...tags.filter((t) => t.startsWith('<' + type)).map((t) => Number(t.match(/\d+/)[0])),
        ]),
      ];
      if (m[2]) add('<' + type + m[2] + '>', '<' + type + m[2] + '>');
      else for (const num of nums) add(String(num), '<' + type + num + '>');
    }
    menu.firstChild.className = 'highlight';
    menu.hidden = false;
    const r = caretBox(el, end);
    menu.style.left = Math.max(6, Math.min(r.left, innerWidth - menu.offsetWidth - 10)) + 'px';
    menu.style.top =
      (r.bottom + menu.offsetHeight + 10 > innerHeight ? r.top - menu.offsetHeight - 5 : r.bottom + 5) + 'px';
  }
  menu.onmousedown = (e) => e.preventDefault();
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target)) hide();
  });
  window.addEventListener('resize', hide);
  $('#paper').addEventListener('scroll', hide);
  function key(e) {
    if (!selection || e.isComposing) return;
    const options = menu.children;
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      options[cursor].className = '';
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options[cursor].className = 'highlight';
      options[cursor].scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.key === 'Tab' || e.key === 'Enter') {
      e.preventDefault();
      options[cursor].click();
    } else if (['ArrowLeft', 'ArrowRight', 'Escape', 'Home', 'End'].includes(e.key)) hide();
  }
  return { refresh, insert, suggest, key, hide };
}

// Read presentation timestamps, including B-frame reordering, without loading the video payload.
