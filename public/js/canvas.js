export function paintStrokes(canvas, strokes = []) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = "#fffaf1";
  ctx.fillRect(0, 0, width, height);
  for (const stroke of strokes) {
    if (!stroke?.points?.length) continue;
    ctx.strokeStyle = stroke.color || "#2a1a0c";
    ctx.lineWidth = stroke.width || 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    stroke.points.forEach((point, index) => {
      const x = point[0] * width;
      const y = point[1] * height;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

export function bindDrawer(canvas, { onStroke, onClear } = {}) {
  let drawing = false;
  let points = [];
  let color = "#2a1a0c";
  let width = 5;
  const strokes = [];

  function pos(event) {
    const rect = canvas.getBoundingClientRect();
    const source = event.touches ? event.touches[0] : event;
    return [
      Math.min(1, Math.max(0, (source.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, (source.clientY - rect.top) / rect.height)),
    ];
  }

  function redraw(preview) {
    paintStrokes(canvas, preview ? [...strokes, preview] : strokes);
  }

  function start(event) {
    event.preventDefault();
    drawing = true;
    points = [pos(event)];
  }

  function move(event) {
    if (!drawing) return;
    event.preventDefault();
    points.push(pos(event));
    redraw({ color, width, points });
  }

  function end() {
    if (!drawing) return;
    drawing = false;
    if (points.length) {
      const stroke = { color, width, points: [...points] };
      strokes.push(stroke);
      onStroke?.(stroke);
    }
    points = [];
    redraw();
  }

  canvas.addEventListener("pointerdown", start);
  canvas.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);

  redraw();

  return {
    setColor(next) {
      color = next;
    },
    setStrokes(next) {
      strokes.splice(0, strokes.length, ...(next || []));
      redraw();
    },
    clear() {
      strokes.length = 0;
      redraw();
      onClear?.();
    },
  };
}
