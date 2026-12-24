async function mp4Times(file) {
  const str = (v, p) => String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + p, 4));
  function box(v, i, end) {
    let n = v.getUint32(i),
      header = 8;
    if (n === 1) {
      n = Number(v.getBigUint64(i + 8));
      header = 16;
    }
    if (!n) n = end - i;
    if (n < header || i + n > end) throw Error();
    return { type: str(v, i + 4), start: i + header, end: i + n };
  }
  let movie;
  for (let i = 0, j = 0; i + 8 <= file.size && j < 1000; j++) {
    const head = new DataView(await file.slice(i, i + 16).arrayBuffer());
    const b = box(head, 0, file.size - i);
    if (b.type === 'moov') {
      if (b.end - b.start > 64 * 1024 * 1024) throw Error();
      movie = new DataView(await file.slice(i + b.start, i + b.end).arrayBuffer());
      break;
    }
    i += b.end;
  }
  if (!movie) throw Error();
  function children(v, type) {
    const result = [];
    for (let i = 0; i + 8 <= v.byteLength; ) {
      const b = box(v, i, v.byteLength);
      if (b.type === type) result.push(new DataView(v.buffer, v.byteOffset + b.start, b.end - b.start));
      i = b.end;
    }
    return result;
  }
  const get = (v, ...path) => path.reduce((a, k) => children(a, k)[0], v);
  const track = children(movie, 'trak').find((v) => str(get(v, 'mdia', 'hdlr'), 8) === 'vide');
  const md = get(track, 'mdia', 'mdhd'),
    scale = md.getUint32(md.getUint8(0) ? 20 : 12);
  const tb = get(track, 'mdia', 'minf', 'stbl'),
    stts = get(tb, 'stts'),
    ctts = get(tb, 'ctts');
  const pts = [];
  let t = 0;
  for (let i = 0; i < stts.getUint32(4); i++) {
    const n = stts.getUint32(8 + 8 * i),
      d = stts.getUint32(12 + 8 * i);
    if (pts.length + n > 2500000) throw Error();
    for (let j = 0; j < n; j++) {
      pts.push(t);
      t += d;
    }
  }
  if (!scale || pts.length < 2) throw Error();
  if (ctts) {
    let k = 0;
    for (let i = 0; i < ctts.getUint32(4); i++) {
      const n = ctts.getUint32(8 + 8 * i),
        shift = ctts.getUint8(0) ? ctts.getInt32(12 + 8 * i) : ctts.getUint32(12 + 8 * i);
      if (k + n > pts.length) throw Error();
      for (let j = 0; j < n; j++) pts[k++] += shift;
    }
    pts.sort((a, b) => a - b);
  }
  let start = pts[0];
  const edts = get(track, 'edts'),
    elst = edts && get(edts, 'elst');
  if (elst && elst.getUint32(4) === 1) {
    const edit = elst.getUint8(0) ? Number(elst.getBigInt64(16)) : elst.getInt32(12);
    if (edit >= 0) start = edit;
  }
  const result = pts.filter((x) => x >= start).map((x) => (x - start) / scale);
  if (result.length < 2) throw Error();
  return result;
}
function frameControls(video) {
  let frames = null,
    serial = 0,
    last = null,
    manual = false,
    samples = [];
  const rate = $('#manual-rate'),
    clock = $('#frame-clock'),
    label = $('#frame-rate');
  const fps = () => Math.max(1, Math.min(240, Number(rate.value) || 30));
  function index(time) {
    if (!frames) return Math.floor(time * fps() + 0.0001);
    let lo = 0,
      hi = frames.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid] <= time + 0.00001) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - 1);
  }
  function display() {
    const time = video.currentTime;
    clock.textContent = time.toFixed(3) + ' 秒 · 第 ' + (index(time) + 1) + ' 帧';
  }
  rate.oninput = () => {
    manual = true;
    display();
  };
  video.addEventListener('timeupdate', display);
  video.addEventListener('loadedmetadata', display);
  if (video.requestVideoFrameCallback) {
    const sample = (_, m) => {
      if (!frames && !manual && last) {
        const dt = m.mediaTime - last.mediaTime;
        if (dt > 0.004 && dt < 0.15 && m.presentedFrames - last.presentedFrames === 1 && !video.seeking) {
          samples.push(dt);
          if (samples.length > 25) samples.shift();
          if (samples.length >= 4)
            rate.value = +(1 / [...samples].sort((a, b) => a - b)[samples.length >> 1]).toFixed(3);
        }
      }
      last = m;
      video.requestVideoFrameCallback(sample);
    };
    video.requestVideoFrameCallback(sample);
  }
  return async (file) => {
    const turn = ++serial;
    frames = null;
    last = null;
    samples = [];
    manual = false;
    rate.value = 30;
    $('#frame-info').hidden = false;
    rate.parentElement.hidden = true;
    label.textContent = '读取帧时间…';
    display();
    try {
      const times = await mp4Times(file);
      if (serial !== turn) return;
      frames = times;
      label.textContent = times.length + ' 帧';
      display();
    } catch {
      if (serial !== turn) return;
      label.textContent = '按帧率估算';
      rate.parentElement.hidden = false;
    }
  };
}
