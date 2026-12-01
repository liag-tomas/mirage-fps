import { BOUNDS, LOCATIONS, SITES, TRAIL, terrainHeight } from './valley-layout.js';

const width = 600, height = 440;
const top = BOUNDS.minZ - 12, bottom = BOUNDS.maxZ + 12;
const unit = height / (bottom - top), span = width / unit;
const left = (BOUNDS.minX + BOUNDS.maxX - span) / 2;
const mapX = x => (x - left) * unit;
const mapY = z => (z - top) * unit;
const rounded = value => Number(value.toFixed(1));
const districts = [SITES.camp, SITES.station, SITES.outpost];
const empty = [];
const floorColors = { building: '#a2a68b', vehicle: '#999c7b', container: '#8c9579', cover: '#75816a' };
const validFootprint = o => o && [o.x, o.z, o.w, o.d].every(Number.isFinite) && o.w > 0 && o.d > 0;
const footprintColor = o => Object.hasOwn(floorColors, o.type) ? floorColors[o.type] : floorColors.building;

let relief, shade, contourSvg, roadSvg;
const baseCache = new WeakMap();
const labelOffsets = {
  landing: [-25, 13], overlook: [-39, 2], camp: [-44, -4],
  station: [54, 6], outpost: [57, -3],
};
const sites = Object.keys(labelOffsets);
const objectives = [
  ['hostages', 'A', '解救平民'], ['bomb', 'B', '通信中枢'], ['exit', 'C', '撤离点'],
];

// Heights and contour intersections are in the same world coordinates as the ground mesh.
function getRelief() {
  if (relief) return relief;
  const cols = 110, rows = 81, stepX = span / cols, stepZ = (bottom - top) / rows;
  const row = cols + 1, field = new Float32Array(row * (rows + 1));
  let max = 0;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const h = terrainHeight(left + i * stepX, top + j * stepZ);
    field[j * row + i] = h;
    max = Math.max(max, h);
  }
  const contours = [];
  for (let level = 10; level <= max; level += 10) {
    const lines = [];
    const edge = (a, b, x, z, dx, dz, points) => {
      if ((a < level) === (b < level)) return;
      const t = (level - a) / (b - a);
      points.push(x + t * dx, z + t * dz);
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * row + i;
      const a = field[k], b = field[k + 1], c = field[k + row + 1], d = field[k + row];
      if (Math.min(a, b, c, d) >= level || Math.max(a, b, c, d) < level) continue;
      const x = left + i * stepX, z = top + j * stepZ, points = [];
      edge(a, b, x, z, stepX, 0, points);
      edge(b, c, x + stepX, z, 0, stepZ, points);
      edge(c, d, x + stepX, z + stepZ, -stepX, 0, points);
      edge(d, a, x, z + stepZ, 0, -stepZ, points);
      // An ambiguous saddle has two contours. Connect on the low side of its centre.
      if (points.length === 8 && ((a < level) === ((a + b + c + d) / 4 < level))) {
        points.push(...points.splice(0, 2));
      }
      lines.push(...points);
    }
    contours.push({ major: level % 30 === 0, lines });
  }
  relief = { cols, rows, row, stepX, stepZ, field, contours };
  return relief;
}

function newCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const canvas = document.createElement('canvas');
  if (typeof canvas.toDataURL !== 'function') return null;
  canvas.width = w; canvas.height = h;
  return canvas;
}

function getShade() {
  if (shade !== undefined) return shade;
  shade = null;
  const w = 360, h = 264, canvas = newCanvas(w, h), ctx = canvas?.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function') return shade;
  const image = ctx.createImageData(w, h);
  if (!image?.data) return shade;
  const { cols, rows, row, stepX, stepZ, field } = getRelief();
  const lights = new Float32Array(field.length);
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const k = j * row + i, a = Math.max(0, i - 1), b = Math.min(cols, i + 1);
    const c = Math.max(0, j - 1), d = Math.min(rows, j + 1);
    const dx = (field[j * row + b] - field[j * row + a]) / ((b - a) * stepX);
    const dz = (field[d * row + i] - field[c * row + i]) / ((d - c) * stepZ);
    lights[k] = 23 * (dx * .75 + dz * .65) / Math.sqrt(1 + dx * dx + dz * dz);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + .5) * cols / w, v = (y + .5) * rows / h;
    const i = Math.floor(u), j = Math.floor(v), k = j * row + i, fx = u - i, fz = v - j;
    const a = field[k], b = field[k + 1], c = field[k + row], d = field[k + row + 1];
    const altitude = ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) / 90;
    const light = (lights[k] * (1 - fx) + lights[k + 1] * fx) * (1 - fz) +
      (lights[k + row] * (1 - fx) + lights[k + row + 1] * fx) * fz;
    const p = (y * w + x) * 4;
    image.data[p] = 34 + altitude * 37 + light;
    image.data[p + 1] = 49 + altitude * 32 + light;
    image.data[p + 2] = 40 + altitude * 24 + light * .8;
    image.data[p + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return shade = { canvas };
}

function gridLines(visit) {
  for (let x = Math.ceil(left / 50) * 50; x <= left + span; x += 50) visit(x, top, x, bottom);
  for (let z = Math.ceil(top / 50) * 50; z <= bottom; z += 50) visit(left, z, left + span, z);
}

function railwayLines(visit) {
  // The two short mineral sidings and their buffer stops in buildRailStation.
  const { x, z } = SITES.station;
  for (const axis of [x + 15.3, x + 26.2]) {
    for (const offset of [-.74, .74]) visit(axis + offset, z - 24.95, axis + offset, z + 21.8);
    for (let s = -24; s < 22; s += 4) visit(axis - 1.3, z + s, axis + 1.3, z + s);
  }
}

function drawReliefLines(ctx) {
  for (const { major, lines } of getRelief().contours) {
    ctx.strokeStyle = major ? 'rgba(190,191,148,.46)' : 'rgba(170,180,139,.31)';
    ctx.lineWidth = major ? .8 : .52;
    ctx.beginPath();
    for (let i = 0; i < lines.length; i += 4) {
      ctx.moveTo(lines[i], lines[i + 1]); ctx.lineTo(lines[i + 2], lines[i + 3]);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(179,199,160,.16)'; ctx.lineWidth = .5; ctx.beginPath();
  gridLines((x, z, x2, z2) => { ctx.moveTo(x, z); ctx.lineTo(x2, z2); });
  ctx.stroke();
}

function drawFeatures(ctx, mapObjects) {
  ctx.fillStyle = 'rgba(144,151,114,.23)'; ctx.strokeStyle = '#838d6d'; ctx.lineWidth = .8;
  for (const s of districts) {
    const x = s.x - s.halfX, z = s.z - s.halfZ, w = s.halfX * 2, d = s.halfZ * 2;
    ctx.fillRect(x, z, w, d); ctx.strokeRect(x, z, w, d);
  }
  ctx.beginPath(); ctx.moveTo(TRAIL[0].x, TRAIL[0].z);
  for (let i = 1; i < TRAIL.length; i++) ctx.lineTo(TRAIL[i].x, TRAIL[i].z);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = 4; ctx.strokeStyle = '#565b45'; ctx.stroke();
  ctx.lineWidth = 1.7; ctx.strokeStyle = '#d0bd83'; ctx.stroke();
  ctx.strokeStyle = '#a0a287'; ctx.lineWidth = .5; ctx.beginPath();
  railwayLines((x, z, x2, z2) => { ctx.moveTo(x, z); ctx.lineTo(x2, z2); });
  ctx.stroke();
  ctx.strokeStyle = '#c8c9aa'; ctx.lineWidth = .45;
  for (const o of mapObjects) if (validFootprint(o)) {
    ctx.fillStyle = footprintColor(o);
    ctx.fillRect(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d);
    ctx.strokeRect(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d);
  }
}

function buildBase(mapObjects) {
  const canvas = newCanvas(1080, 792), ctx = canvas?.getContext('2d');
  if (!ctx) return null;
  const pixel = canvas.width / span;
  ctx.setTransform(pixel, 0, 0, pixel, -left * pixel, -top * pixel);
  const shaded = getShade();
  if (shaded) ctx.drawImage(shaded.canvas, left, top, span, bottom - top);
  else {
    ctx.fillStyle = '#293a2e'; ctx.fillRect(left, top, span, bottom - top);
  }
  drawReliefLines(ctx);
  drawFeatures(ctx, mapObjects);
  return canvas;
}

// The caller provides a player-centred and rotated context. All static building,
// container and vehicle footprints are included, leaving only live symbols to overlay.
export function drawValleyBase(ctx, world, scale) {
  if (!ctx || !Number.isFinite(scale) || scale <= 0) return;
  const objects = Array.isArray(world?.mapObjects) ? world.mapObjects : empty;
  let cached = baseCache.get(objects);
  if (!cached || cached.count !== objects.length) {
    cached = { count: objects.length, canvas: buildBase(objects) };
    baseCache.set(objects, cached);
  }
  if (cached.canvas) {
    ctx.drawImage(cached.canvas, left * scale, top * scale, span * scale, (bottom - top) * scale);
    return;
  }
  // Headless game tests can supply a minimal mock context without a raster canvas.
  ctx.save(); ctx.scale(scale, scale); drawFeatures(ctx, objects); ctx.restore();
}

function svgContours() {
  if (contourSvg !== undefined) return contourSvg;
  const r = v => Math.round(v);
  const contours = getRelief().contours.map(({ major, lines }) => {
    // Join adjoining cell edges so a long contour is represented by one small polyline.
    const nodes = new Map();
    const vertex = (x, z) => {
      const u = r(mapX(x)), v = r(mapY(z)), key = u * (height + 1) + v;
      if (!nodes.has(key)) nodes.set(key, { u, v, edges: [] });
      return nodes.get(key);
    };
    for (let i = 0; i < lines.length; i += 4) {
      const a = vertex(lines[i], lines[i + 1]), b = vertex(lines[i + 2], lines[i + 3]);
      if (a === b) continue;
      const edge = { a, b };
      a.edges.push(edge); b.edges.push(edge);
    }
    let d = '';
    const trace = start => {
      let node = start, part = '', edge;
      while ((edge = node.edges.find(e => !e.used))) {
        edge.used = true;
        node = edge.a === node ? edge.b : edge.a;
        part += ' ' + node.u + ' ' + node.v;
      }
      if (part) d += 'M' + start.u + ' ' + start.v + part;
    };
    for (const n of nodes.values()) if (n.edges.length === 1) trace(n);
    for (const n of nodes.values()) trace(n);
    return '<path d="' + d + '" fill="none" stroke="#bec394" opacity="' + (major ? '.44' : '.3') + '" stroke-width="' + (major ? '.68' : '.43') + '"/>';
  }).join('');
  let grid = '';
  gridLines((x, z, x2, z2) => { grid += 'M' + r(mapX(x)) + ' ' + r(mapY(z)) + 'L' + r(mapX(x2)) + ' ' + r(mapY(z2)); });
  return contourSvg = contours + '<path d="' + grid + '" stroke="#a5bb96" stroke-width=".45" opacity=".25"/>';
}

function svgFeatures(objects) {
  const rect = (x, z, w, d, fill) => '<rect x="' + rounded(mapX(x)) + '" y="' + rounded(mapY(z)) + '" width="' + rounded(w * unit) + '" height="' + rounded(d * unit) + '" fill="' + fill + '"/>';
  const pads = districts.map(s => rect(s.x - s.halfX, s.z - s.halfZ, 2 * s.halfX, 2 * s.halfZ, '#566348')).join('');
  roadSvg ??= TRAIL.map((p, i) => (i ? 'L' : 'M') + rounded(mapX(p.x)) + ' ' + rounded(mapY(p.z))).join('');
  let tracks = '';
  railwayLines((x, z, x2, z2) => { tracks += 'M' + rounded(mapX(x)) + ' ' + rounded(mapY(z)) + 'L' + rounded(mapX(x2)) + ' ' + rounded(mapY(z2)); });
  const buildings = objects.filter(validFootprint).map(o => rect(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d, footprintColor(o))).join('');
  return '<g fill-opacity=".64" stroke="#8c9678" stroke-width=".65">' + pads + '</g><path d="' + roadSvg + '" fill="none" stroke="#626449" stroke-width="4" stroke-linejoin="round"/><path d="' + roadSvg + '" fill="none" stroke="#d7c58a" stroke-width="1.5" stroke-linejoin="round"/><path d="' + tracks + '" stroke="#a0a287" stroke-width=".5"/><g stroke="#c5c6a7" stroke-width=".42">' + buildings + '</g>';
}

function siteLabel(key) {
  const site = SITES[key], x = rounded(mapX(site.x)), y = rounded(mapY(site.z));
  const [dx, dy] = labelOffsets[key], side = Math.sign(dx), end = dx - side * 5;
  const dot = key === 'landing' ? '<path d="M0-4l4 7h-8z" fill="#d2e8ba"/>' :
    key === 'overlook' ? '<circle r="3" fill="#273429" stroke="#dbd2a7" stroke-width="1.5"/>' : '';
  return '<g transform="translate(' + x + ' ' + y + ')"><path d="M' + side * 4 + ' 0L' + end + ' ' + dy + '" stroke="#c4c7a7" opacity=".65" stroke-width=".8"/>' + dot +
    '<text x="' + dx + '" y="' + (dy + 4) + '" text-anchor="' + (side < 0 ? 'end' : 'start') + '" font-size="12" fill="#e2e4c9" stroke="#29372c" stroke-width="3.5" paint-order="stroke">' + site.name + '</text></g>';
}

function objectiveSymbol([key, letter, title], interactive) {
  const point = LOCATIONS[key], label = letter + ' · ' + title;
  const tag = interactive ? 'a' : 'g';
  const attrs = interactive ? ' href="#map-intel" aria-label="' + label + '"' : ' pointer-events="none"';
  const shape = key === 'exit' ? '<circle r="7.5" fill="#293e31" stroke="#c5deb4" stroke-width="1.5"/>' :
    '<rect x="-7.5" y="-7.5" width="15" height="15" rx=".8" fill="#d6c28c" stroke="#394131" stroke-width="1"/>';
  return '<' + tag + ' class="map-point" data-action="intel" data-intel="' + key + '"' + attrs + ' transform="translate(' + rounded(mapX(point.x)) + ' ' + rounded(mapY(point.z)) + ')"><title>' + label + '</title><circle r="10.5" fill="transparent"/>' + shape +
    '<text y="3.6" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="' + (key === 'exit' ? '#deebce' : '#29362a') + '">' + letter + '</text></' + tag + '>';
}

export function valleyOverview(extraClass = '', mapObjects = empty) {
  const classes = String(extraClass).split(/\s+/).filter(c => /^[a-zA-Z][\w-]*$/.test(c));
  const objects = Array.isArray(mapObjects) ? mapObjects : empty;
  const interactive = classes.includes('large-map'), shaded = getShade();
  if (shaded && !shaded.url) shaded.url = shaded.canvas.toDataURL('image/webp', .82);
  const scaleBar = rounded(unit * 50);
  return '<svg xmlns="http://www.w3.org/2000/svg" class="' + ['overview-map', ...classes].join(' ') + '" viewBox="0 0 600 440" role="' + (interactive ? 'group' : 'img') + '" aria-label="禁区疑云 · 巴什山谷地形与任务地图"><title>巴什山谷地形图</title><desc>自南谷降落区，登上风口观察哨，穿越小兵营和巴什货运站，抵达尖塔哨所。等高距 10 米。</desc><rect width="600" height="440" fill="#2d3d30"/>' +
    (shaded ? '<image href="' + shaded.url + '" width="600" height="440" preserveAspectRatio="none"/>' : '') + svgContours() + svgFeatures(objects) +
    '<g font-family="system-ui,Microsoft YaHei,sans-serif">' + sites.map(siteLabel).join('') + objectives.map(o => objectiveSymbol(o, interactive)).join('') + '</g>' +
    '<g transform="translate(563 54)" fill="#d3dbba" font-family="monospace" text-anchor="middle"><text y="-11" font-size="10">N</text><path d="m0-6 4 12-4-3-4 3z"/></g>' +
    '<g transform="translate(23 405)" fill="#c4d0b2" font-size="9" font-family="monospace"><path d="M0 0v5h' + scaleBar + 'v-5" stroke="#c4d0b2" stroke-width="1" fill="none"/><text y="18">50 m</text></g></svg>';
}
