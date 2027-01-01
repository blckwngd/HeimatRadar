// print.js — the map on the printed sheet (druck.html).
//
// The screen map is made for zooming: at the scale of a whole village it shows
// no street names at all. Paper cannot be zoomed, so the sheet gets its own
// drawing: street names first, everything else quiet, readable in greyscale.
//
// SCALE: the map element is laid out PRINT_SCALE times larger than its frame
// and shrunk with CSS (print.css). That makes the vector tiles one zoom level
// more detailed, which is where the names of small streets start. All sizes
// below are map pixels: 1 pt on paper = 2.67 px.

const PRINT_SCALE = 2
const PRINT_PIXEL_RATIO = 2         // together with PRINT_SCALE about 380 dpi
const MM = 96 / 25.4
const PAGE_HEIGHT_MM = 273          // A4 minus margins, see print.css
const MIN_MAP_MM = 110            // if the list does not fit below this, it runs on to page 2
const FIT_PADDING = 44              // keeps the outer numbers inside the frame
const SHORT_NAME_PX = 17
const BESIDE_STREET_PX = 26         // how far a name may move off a street covered by numbers
const SHORT_NAME_ROUNDS = 10        // positions tried for a name that does not fit at first

const PRINT_STYLE_COLORS = {
  ground: '#ffffff', green: '#e9f0e2', water: '#cfdde8', building: '#e2dfda',
  casing: '#8c8880', road: '#ffffff', mainRoad: '#f1ead2', path: '#aaa59c', rail: '#9a9a9a',
}

/** Our own style on top of the tile source: few layers, dark names. */
function printStyle(base) {
  const C = PRINT_STYLE_COLORS
  const src = 'openmaptiles'
  const cls = (...names) => ['match', ['get', 'class'], names, true, false]
  const width = (at14, at17) => ['interpolate', ['exponential', 1.5], ['zoom'], 13, at14 * 0.7, 14, at14, 17, at17]
  const line = (id, filter, color, w, extra = {}) => ({
    id, type: 'line', source: src, 'source-layer': 'transportation', filter,
    layout: { 'line-cap': extra.dash ? 'butt' : 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': w, ...(extra.dash ? { 'line-dasharray': extra.dash } : {}) },
  })
  const fill = (id, layer, color, filter) => ({
    id, type: 'fill', source: src, 'source-layer': layer, paint: { 'fill-color': color }, ...(filter ? { filter } : {}),
  })
  const small = cls('minor'), mid = cls('secondary', 'tertiary'), big = cls('trunk', 'primary', 'motorway')
  const service = ['all', cls('service', 'track'), ['!', ['has', 'service']]]
  return {
    version: 8,
    glyphs: base.glyphs,
    sources: { [src]: base.sources[src] },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': C.ground } },
      fill('green', 'landcover', C.green, cls('wood', 'grass')),
      fill('park', 'park', C.green),
      fill('cemetery', 'landuse', C.green, cls('cemetery', 'pitch')),
      fill('water', 'water', C.water),
      { id: 'stream', type: 'line', source: src, 'source-layer': 'waterway', paint: { 'line-color': C.water, 'line-width': 4 } },
      fill('building', 'building', C.building),
      line('path', cls('path', 'pedestrian'), C.path, 2, { dash: [3, 2] }),
      line('rail', cls('rail'), C.rail, 3),
      line('service', service, C.casing, width(1.5, 4)),
      line('small-casing', small, C.casing, width(8, 32)),
      line('mid-casing', mid, C.casing, width(11, 40)),
      line('big-casing', big, C.casing, width(14, 48)),
      line('small', small, C.road, width(5.5, 28)),
      line('mid', mid, C.mainRoad, width(8.5, 36)),
      line('big', big, C.mainRoad, width(11, 44)),
    ],
  }
}

/** Street names. `streets` are the ones with stalls: bold, and placed first. */
function streetNameLayer(id, streets, { withStalls }) {
  const has = ['in', ['get', 'name'], ['literal', streets]]
  return {
    id, type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation_name',
    filter: ['all', ['has', 'name'], ['match', ['get', 'class'], ['motorway', 'path', 'rail'], withStalls, true],
      withStalls ? has : ['!', has]],
    layout: {
      'symbol-placement': 'line', 'symbol-spacing': withStalls ? 700 : 900,
      'text-field': ['get', 'name'], 'text-font': [withStalls ? 'Noto Sans Bold' : 'Noto Sans Regular'],
      'text-size': withStalls ? 21 : 17, 'text-max-angle': 40, 'text-padding': 3,
    },
    paint: { 'text-color': withStalls ? '#000' : '#444', 'text-halo-color': '#fff', 'text-halo-width': 3 },
  }
}

const emptyGeo = () => ({ type: 'FeatureCollection', features: [] })

const drawn = (gl) => new Promise(resolve => gl.once('idle', resolve))
const shownNames = (gl, layer) => new Set(gl.queryRenderedFeatures({ layers: [layer] }).map(f => f.properties.name))

/** Usual map spelling where space is short. */
const abbreviate = (name) => name.replace(/([Ss])tra(ß|ss)e\b/g, '$1tr.')

/** Point at distance `d` along a line of screen points. */
function pointAlong(line, d) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], l = Math.hypot(b.x - a.x, b.y - a.y)
    if (d <= l || i === line.length - 1) {
      const t = l ? Math.min(1, d / l) : 0
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    d -= l
  }
  return line[0]
}

/** Possible places for the name of each street, best first: no number in the way, street straight. */
function namePlaces(gl, streets, groups) {
  const wanted = new Set(streets), places = {}
  const pins = groups.map(g => gl.project([g.lon, g.lat]))
  const { clientWidth: w, clientHeight: h } = gl.getContainer()
  for (const f of gl.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation_name' })) {
    const name = f.properties.name
    if (!wanted.has(name)) continue
    const half = abbreviate(name).length * SHORT_NAME_PX * 0.3 + 4
    for (const c of f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]) {
      if (!Array.isArray(c[0])) continue
      const line = c.map(p => gl.project(p))
      const length = line.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - line[i].x, p.y - line[i].y), 0)
      for (let d = Math.min(length / 2, 20); d <= length; d += 25) {
        const onRoad = pointAlong(line, d), a = pointAlong(line, Math.max(0, d - half)), b = pointAlong(line, Math.min(length, d + half))
        let angle = Math.atan2(b.y - a.y, b.x - a.x)
        const cos = Math.cos(angle), sin = Math.sin(angle)
        const dx = Math.abs(cos) * half + 12, dy = Math.abs(sin) * half + 12
        const bend = Math.abs((onRoad.x - a.x) * sin - (onRoad.y - a.y) * cos)
        const beyond = Math.max(0, half - d) + Math.max(0, half - (length - d))
        if (cos < 0) angle += Math.PI
        for (const side of [0, -BESIDE_STREET_PX, BESIDE_STREET_PX]) {
          const m = { x: onRoad.x - sin * side, y: onRoad.y + cos * side }
          if (m.x < dx || m.y < dy || m.x > w - dx || m.y > h - dy) continue
          const covered = pins.filter(p => {
            const along = Math.abs((p.x - m.x) * cos + (p.y - m.y) * sin), across = Math.abs((p.y - m.y) * cos - (p.x - m.x) * sin)
            return along < half + numberPx / 2 && across < (SHORT_NAME_PX + numberPx) / 2
          }).length
          const at = gl.unproject(m);
          (places[name] ||= []).push({
            at: [at.lng, at.lat], x: m.x, y: m.y, angle: angle * 180 / Math.PI,
            cost: covered * 1000 + bend * 3 + beyond + (side ? 100 : 0),
          })
        }
      }
    }
  }
  for (const name in places) places[name].sort((a, b) => a.cost - b.cost)
  return places
}

/**
 * Streets with stalls whose name does not fit along the line get it as a
 * straight text. Names may still be in each other's way, so those that were
 * not drawn move on to their next place.
 */
async function placeShortNames(gl, streets, groups) {
  const shown = shownNames(gl, 'names-stalls')
  const places = namePlaces(gl, streets.filter(s => !shown.has(s)), groups)
  const current = {}
  for (const name in places) current[name] = places[name].shift()
  for (let round = 0; round < SHORT_NAME_ROUNDS && Object.keys(current).length; round++) {
    if (!gl.getSource('short')) return
    const done = drawn(gl)
    gl.getSource('short').setData({
      type: 'FeatureCollection',
      features: Object.entries(current).map(([name, p]) => (
        { type: 'Feature', properties: { name, label: abbreviate(name), angle: p.angle }, geometry: { type: 'Point', coordinates: p.at } })),
    })
    await done
    const fits = shownNames(gl, 'names-short')
    let moved = false
    for (const name in current) {
      if (fits.has(name)) continue
      const old = current[name]
      const next = places[name].findIndex(p => Math.hypot(p.x - old.x, p.y - old.y) > 30)
      if (next < 0) continue
      current[name] = places[name].splice(next, 1)[0]
      moved = true
    }
    if (!moved) return
  }
}

/** Points along the frame: they keep names from being cut off at the edge. */
function framePoints(gl) {
  const { clientWidth: w, clientHeight: h } = gl.getContainer(), pts = []
  for (let x = 0; x <= w; x += 12) pts.push([x, 0], [x, h])
  for (let y = 0; y <= h; y += 12) pts.push([0, y], [w, y])
  return pts.map(p => gl.unproject(p).toArray())
}

/**
 * Tell the map where the numbers are, so that names keep clear of them, and
 * which streets matter. Runs again whenever the stalls change.
 */
async function updatePrintLabels(gl, groups, staende) {
  const streets = [...new Set(staende.map(s => s.strasse).filter(Boolean))]
  for (const id of ['names-short', 'names-stalls', 'names-other', 'pins']) if (gl.getLayer(id)) gl.removeLayer(id)
  for (const id of ['short', 'pins']) if (gl.getSource(id)) gl.removeSource(id)
  if (gl.hasImage('pin-space')) gl.removeImage('pin-space')
  const n = numberPx + 4
  gl.addImage('pin-space', { width: n, height: n, data: new Uint8Array(n * n * 4) })
  gl.addSource('short', { type: 'geojson', data: emptyGeo() })
  gl.addSource('pins', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: [
        ...groups.map(g => ({ type: 'Feature', properties: { size: 1 }, geometry: { type: 'Point', coordinates: [g.lon, g.lat] } })),
        ...framePoints(gl).map(p => ({ type: 'Feature', properties: { size: 0.25 }, geometry: { type: 'Point', coordinates: p } })),
      ],
    },
  })
  // The topmost layer is placed first: numbers, then streets with stalls, then the rest.
  gl.addLayer(streetNameLayer('names-other', streets, { withStalls: false }))
  gl.addLayer({
    id: 'names-short', type: 'symbol', source: 'short',
    layout: {
      'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': SHORT_NAME_PX, 'text-max-width': 30,
      'text-rotate': ['get', 'angle'], 'text-rotation-alignment': 'map', 'text-padding': 1,
    },
    paint: { 'text-color': '#000', 'text-halo-color': '#fff', 'text-halo-width': 3 },
  })
  gl.addLayer(streetNameLayer('names-stalls', streets, { withStalls: true }))
  gl.addLayer({
    id: 'pins', type: 'symbol', source: 'pins',
    layout: { 'icon-image': 'pin-space', 'icon-size': ['get', 'size'], 'icon-allow-overlap': true, 'icon-padding': 0 },
  })
  await drawn(gl)
  if (gl.getSource('short')) await placeShortNames(gl, streets, groups)
}

/**
 * Height of the map frame: as tall as the shape of the market needs, at most
 * one page. If the list then still fits below, everything stays on one page.
 */
function setPrintMapHeight(staende) {
  const frame = map.getContainer().parentElement
  const mm = (sel) => document.querySelector(sel).getBoundingClientRect().height / MM
  const free = PAGE_HEIGHT_MM - mm('.hr-sheet-head') - 12
  const below = free - mm('.hr-sheet-table') - mm('.hr-sheet-foot') - 10
  const pts = staende.filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lon)).map(s => map.project([s.lat, s.lon], 16))
  let need = MIN_MAP_MM
  if (pts.length) {
    const b = L.bounds(pts), size = b.getSize()
    const w = frame.clientWidth * PRINT_SCALE - 2 * FIT_PADDING
    need = ((size.y / Math.max(size.x, 1)) * w + 2 * FIT_PADDING) / PRINT_SCALE / MM
  }
  let height = Math.max(MIN_MAP_MM, Math.min(need, free))
  if (below >= MIN_MAP_MM) height = Math.min(height, below)
  frame.style.height = height.toFixed(1) + 'mm'
  map.invalidateSize({ animate: false })
}

/** Adds the base map once and returns the MapLibre map when it is ready. */
let printBasemapReady = null
function printBasemap(tiles, viaProxy) {
  return printBasemapReady ||= (async () => {
    const r = await fetch(viaProxy(tiles + 'styles/liberty'))
    if (!r.ok) throw new Error('map style: HTTP ' + r.status)
    const layer = L.maplibreGL({
      style: printStyle(await r.json()),
      transformRequest: (url) => ({ url: viaProxy(url) }),
      padding: 0,
      pixelRatio: PRINT_PIXEL_RATIO,
      fadeDuration: 0,
      preserveDrawingBuffer: true,       // otherwise the canvas is empty on paper
    }).addTo(map)
    const gl = layer.getMaplibreMap()
    await new Promise(resolve => gl.once('load', resolve))
    return gl
  })()
}
