import { i18n, t } from './i18n/index.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function fitPointView(points, includeOriginX = false) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => -y);
  if (includeOriginX) xs.push(0);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const pad = 0.18 * Math.max(width, height, 0.01);
  return [left - pad, top - pad, width + 2 * pad, height + 2 * pad];
}

export function pointFromScreen(inverse, x, y) {
  return [inverse.a * x + inverse.c * y + inverse.e, -(inverse.b * x + inverse.d * y + inverse.f)];
}

export function createPointEditor(svg, {
  label, closed, includeOriginX, canDrag, onSelect, onStart, onEdit, onCancel, onEditFields, signal,
}) {
  const document = svg.ownerDocument;
  const window = document.defaultView;
  const element = (name, className) => {
    const node = document.createElementNS(SVG_NS, name);
    node.setAttribute('class', className);
    return node;
  };
  const grid = element('path', 'point-grid');
  const axes = element('path', 'point-axes');
  const line = element('path', 'point-outline');
  const polygon = element('path', 'point-polygon');
  const markers = element('g', 'point-markers');
  const handles = [];
  let points = [];
  let outline = [];
  let controlPolygon;
  let selected = 0;
  let view;
  let drawnView;
  let drag;
  let frame;
  let lastPreview = -Infinity;
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', label);
  svg.append(grid, axes, polygon, line, markers);

  function translateHandle(handle, index) {
    const values = { index: i18n.number(index + 1) };
    if (handle.overlapping.length) values.others = i18n.list(handle.overlapping.map(value => i18n.number(value)));
    handle.node.setAttribute('aria-label', t(handle.overlapping.length ? 'points.overlap' : 'points.point', values));
  }
  i18n.subscribe(() => handles.forEach(translateHandle), signal);

  function drawGrid() {
    if (view === drawnView) return;
    drawnView = view;
    const [x, y, width, height] = view;
    svg.setAttribute('viewBox', view.join(' '));
    // Use a power of ten to keep the grid readable at different scales.
    const step = 10 ** Math.floor(Math.log10(Math.max(width, height) / 5));
    const lines = [];
    for (let i = Math.ceil(x / step); i * step <= x + width; i++) lines.push(`M${i * step},${y}v${height}`);
    for (let i = Math.ceil(y / step); i * step <= y + height; i++) lines.push(`M${x},${i * step}h${width}`);
    grid.setAttribute('d', lines.join(' '));
    axes.setAttribute('d', `M0,${y}v${height} M${x},0h${width}`);
  }

  function draw() {
    drawGrid();
    const [, , width, height] = view;
    line.setAttribute('d', `M${outline.map(([px, py]) => `${px},${-py}`).join('L')}${closed ? 'Z' : ''}`);
    polygon.setAttribute('d', controlPolygon ? `M${points.map(([px, py]) => `${px},${-py}`).join('L')}` : '');
    handles.forEach((handle, index) => {
      const { node, number } = handle;
      const point = drag?.index === index && drag.invalid ? drag.candidate : points[index];
      node.style.display = point ? '' : 'none';
      if (!point) return;
      node.setAttribute('transform', `translate(${point[0]} ${-point[1]})`);
      node.setAttribute('aria-pressed', String(index === selected));
      node.classList.toggle('point-invalid', Boolean(drag?.index === index && drag.invalid));
      number.setAttribute('font-size', String(Math.max(width, height) / 22));
      const overlapping = points.flatMap(([px, py], i) =>
        i !== index && px === point[0] && py === point[1] ? [i + 1] : []);
      if (overlapping.join() !== handle.overlapping.join()) {
        handle.overlapping = overlapping;
        translateHandle(handle, index);
      }
      number.textContent = overlapping.length ? [index + 1, ...overlapping].sort((a, b) => a - b).join('/') : index + 1;
    });
  }

  function update(nextPoints, nextOutline, nextSelected, showPolygon = false) {
    points = nextPoints;
    outline = nextOutline;
    selected = nextSelected;
    controlPolygon = showPolygon;
    view ??= fitPointView([...points, ...outline], includeOriginX);
    while (handles.length < points.length) {
      const index = handles.length;
      const node = element('g', 'point-handle');
      node.dataset.pointIndex = index;
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'button');
      const hit = element('path', 'point-hit');
      const dot = element('path', 'point-dot');
      for (const shape of [hit, dot]) shape.setAttribute('d', 'M0,0h0');
      const number = element('text', 'point-number');
      number.setAttribute('dx', '0.65em');
      number.setAttribute('dy', '-0.5em');
      number.textContent = index + 1;
      node.append(hit, dot, number);
      markers.append(node);
      const handle = { node, number, overlapping: [] };
      handles.push(handle);
      translateHandle(handle, index);
    }
    svg.classList.toggle('point-editor-draggable', canDrag());
    draw();
  }

  function reframe() {
    if (drag || !points.length) return;
    view = fitPointView([...points, ...outline], includeOriginX);
    draw();
  }

  function finish() {
    const current = drag;
    drag = null;
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
    if (svg.hasPointerCapture(current.id)) svg.releasePointerCapture(current.id);
    return current;
  }

  function cancel() {
    if (!drag) return;
    finish();
    onCancel();
    draw();
  }

  function candidate(event, current) {
    const matrix = svg.getScreenCTM();
    if (!matrix || ['a', 'b', 'c', 'd'].some((key) => matrix[key] !== current.matrix[key])) return null;
    const [x, y] = pointFromScreen(matrix.inverse(), event.clientX, event.clientY);
    if (x === current.start[0] && y === current.start[1]) return current.origin;
    return [x + current.offset[0], y + current.offset[1]].map((value) => Number(value.toFixed(4)));
  }

  svg.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('[data-point-index]');
    if (!handle || event.button !== 0 || drag) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const [x, y] = pointFromScreen(matrix.inverse(), event.clientX, event.clientY);
    // Dense outlines can have overlapping touch targets. Choose the closest point.
    let index = Number(handle.dataset.pointIndex);
    if (points[selected]?.every((value, i) => value === points[index][i])) index = selected;
    let closest = Math.hypot(points[index][0] - x, points[index][1] - y);
    for (const [i, [px, py]] of points.entries()) {
      const distance = Math.hypot(px - x, py - y);
      if (distance >= closest) continue;
      index = i;
      closest = distance;
    }
    handles[index].node.focus({ preventScroll: true });
    onSelect(index);
    if (!canDrag()) return;
    const origin = points[index];
    svg.setPointerCapture(event.pointerId);
    if (onStart?.() === false) {
      svg.releasePointerCapture(event.pointerId);
      return;
    }
    drag = { id: event.pointerId, index, matrix, origin, start: [x, y], offset: [origin[0] - x, origin[1] - y] };
    lastPreview = -Infinity;
    event.preventDefault();
  }, { signal });

  function renderPreview(time) {
    frame = undefined;
    if (!canDrag()) return cancel();
    if (time - lastPreview < 32) {
      const [x, y] = drag.candidate;
      handles[drag.index].node.setAttribute('transform', `translate(${x} ${-y})`);
      frame = window.requestAnimationFrame(renderPreview);
      return;
    }
    lastPreview = time;
    drag.invalid = false;
    drag.invalid = !onEdit(drag.index, drag.candidate, true);
    if (drag.invalid) draw();
  }

  svg.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    drag.candidate = candidate(event, drag);
    if (!drag.candidate) return cancel();
    frame ??= window.requestAnimationFrame(renderPreview);
  }, { signal });
  svg.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return;
    const current = finish();
    const point = candidate(event, current);
    if (!canDrag() || !point || point.every((value, i) => value === current.origin[i])) onCancel();
    else if (!onEdit(current.index, point, false)) onCancel(true);
    draw();
  }, { signal });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    svg.addEventListener(type, (event) => { if (drag?.id === event.pointerId) cancel(); }, { signal });
  }
  svg.addEventListener('focusin', (event) => {
    if (event.target.dataset.pointIndex !== undefined) onSelect(Number(event.target.dataset.pointIndex));
  }, { signal });
  svg.addEventListener('keydown', (event) => {
    if (event.target.dataset.pointIndex === undefined || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    onEditFields(Number(event.target.dataset.pointIndex));
  }, { signal });
  document.addEventListener('keydown', (event) => {
    if (drag && event.key === 'Escape') {
      event.preventDefault();
      cancel();
    }
  }, { signal });
  signal.addEventListener('abort', cancel, { once: true });

  return { update, reframe, cancel };
}
