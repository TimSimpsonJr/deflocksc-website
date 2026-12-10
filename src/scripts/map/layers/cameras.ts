/**
 * Camera layer.
 *
 * Everything Deflock-camera-specific: vendor reference images, the
 * directional cone icon, direction parsing, the camera popup, and the
 * dot / cone layers with their event handlers.
 */

import maplibregl from 'maplibre-gl';
import { escapeHtml } from '../../../lib/escape-html.js';
import { COLOR, VALUE, withAlpha } from '../../../lib/design-tokens.js';

// --- Vendor image lookup ---

const vendorImages = new Map<string, string>();

async function loadVendorImages(): Promise<void> {
  try {
    const res = await fetch('https://cms.deflock.me/items/lprVendors');
    if (!res.ok) return;
    const { data } = await res.json();
    for (const vendor of data) {
      if (vendor.urls?.length && vendor.fullName) {
        vendorImages.set(vendor.fullName, vendor.urls[0].url);
      }
    }
  } catch {
    // Non-critical — popups just won't have vendor images
  }
}

function getVendorImageUrl(manufacturer: string | null): string | null {
  if (!manufacturer) return null;
  return vendorImages.get(manufacturer) ?? null;
}

// --- Wikimedia thumbnail URL ---

export function wikimediaThumbnailUrl(filename: string): string {
  const clean = filename.replace(/^File:/, '').replace(/ /g, '_');
  return `https://commons.wikimedia.org/w/thumb.php?f=${encodeURIComponent(clean)}&w=300`;
}

// --- Direction parsing ---

export function parseDirection(tags: Record<string, string> | undefined): number | null {
  if (!tags) return null;
  const raw = tags['direction'] || tags['camera:direction'];
  if (!raw) return null;
  const first = String(raw).split(';')[0].trim();

  // Range format "138-183" -> midpoint
  if (/^\d+-\d+$/.test(first)) {
    const [a, b] = first.split('-').map(Number);
    return (a + b) / 2;
  }

  // Cardinal directions
  const cardinals: Record<string, number> = {
    N: 0, NNE: 22.5, NE: 45, ENE: 67.5,
    E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
    S: 180, SSW: 202.5, SW: 225, WSW: 247.5,
    W: 270, WNW: 292.5, NW: 315, NNW: 337.5,
  };
  const upper = first.toUpperCase();
  if (upper in cardinals) return cardinals[upper];

  // Numeric degrees
  const deg = Number(first);
  return isNaN(deg) ? null : deg;
}

// --- Directional cone image ---

export function createConeImage(): { width: number; height: number; data: Uint8ClampedArray } {
  const coneSize = 80;
  const coneCanvas = document.createElement('canvas');
  coneCanvas.width = coneSize;
  coneCanvas.height = coneSize;
  const ctx = coneCanvas.getContext('2d')!;
  const cx = coneSize / 2;
  const cy = coneSize / 2;
  const radius = 36;
  const halfAngle = 25 * (Math.PI / 180);

  // Draw cone/wedge pointing up (0deg = north)
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  const startAngle = -Math.PI / 2 - halfAngle;
  const endAngle = -Math.PI / 2 + halfAngle;
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.closePath();
  ctx.fillStyle = withAlpha(COLOR['primary-bright'], 0.45);
  ctx.fill();

  // Center dot
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fillStyle = COLOR['primary-bright'];
  ctx.fill();
  ctx.strokeStyle = COLOR['primary-deep'];
  ctx.lineWidth = VALUE['--map-camera-stroke-width'];
  ctx.stroke();

  return {
    width: coneSize,
    height: coneSize,
    data: ctx.getImageData(0, 0, coneSize, coneSize).data,
  };
}

// --- Camera popup ---

function showCameraPopup(map: maplibregl.Map, e: maplibregl.MapLayerMouseEvent): void {
  if (!e.features?.length) return;
  const feat = e.features[0];
  const coords = (feat.geometry as GeoJSON.Point).coordinates.slice() as [number, number];
  const props = feat.properties;

  // Parse properties (MapLibre stringifies nested values)
  const id = props.id;
  const manufacturer = props.manufacturer && props.manufacturer !== 'null' ? props.manufacturer : null;
  const operator = props.operator && props.operator !== 'null' ? props.operator : null;
  const direction = props.direction != null && props.direction !== 'null' ? Number(props.direction) : null;
  const wikimedia = props.wikimedia_commons && props.wikimedia_commons !== 'null' ? props.wikimedia_commons : null;

  // Resolve image: wikimedia photo takes priority, then vendor reference image
  const imageUrl = wikimedia
    ? wikimediaThumbnailUrl(wikimedia)
    : getVendorImageUrl(manufacturer);

  let html = '<div class="camera-popup">';

  if (imageUrl) {
    const label = manufacturer ? escapeHtml(manufacturer) + ' LPR' : 'ALPR Camera';
    html += `<div class="camera-popup-img"><img src="${escapeHtml(imageUrl)}" alt="${label}" loading="lazy" /><span class="camera-popup-img-label">${label}</span></div>`;
  } else {
    html += '<div class="camera-popup-img camera-popup-img-empty"><span>ALPR Camera</span></div>';
  }

  if (manufacturer) {
    html += `<div class="camera-popup-mfr">Made by<br><strong>${escapeHtml(manufacturer)}</strong></div>`;
  }

  if (operator && operator !== manufacturer) {
    html += `<div class="camera-popup-op">Operated by ${escapeHtml(operator)}</div>`;
  }

  if (direction !== null) {
    html += `<div class="camera-popup-dir">Facing ${Math.round(direction)}&deg;</div>`;
  }

  html += `<a class="camera-popup-link" href="https://www.openstreetmap.org/node/${encodeURIComponent(String(id))}" target="_blank" rel="noopener">&#x2197; VIEW ON OSM</a>`;

  html += '</div>';

  // Privacy-friendly analytics event (no personal data sent)
  if (typeof umami !== 'undefined') umami.track('camera-popup-viewed');

  new maplibregl.Popup({ closeButton: true, maxWidth: '260px', offset: 12 })
    .setLngLat(coords)
    .setHTML(html)
    .addTo(map);
}

// --- Layers ---

/** Add/teardown order. Exported so the declustering guard test can assert the contract. */
export const CAMERA_LAYER_IDS = ['camera-dots', 'camera-cones'];

/** Per-map event teardown, so removeCameraLayers can unbind what it bound. */
const cameraTeardowns = new WeakMap<maplibregl.Map, () => void>();

export function addCameraLayers(map: maplibregl.Map, geojson: GeoJSON.FeatureCollection): void {
  // Popups read this lazily on click, so there is no need to block setup on it.
  void loadVendorImages();

  // Unclustered (design 2026-09-17 §3). MapSection clips the fed set to
  // SC_BOUNDS before setData, so this source only ever holds the ~6,500
  // SC-area cameras, which draw individually without clustering.
  map.addSource('cameras', {
    type: 'geojson',
    data: geojson,
    cluster: false,
  });

  // A dot under EVERY camera — directional ones included — so a camera whose
  // cone fades on zoom-out is still visible as a dot, never nothing. Radius
  // scales with zoom (starting point; tune live). This is the SOLE interactive
  // layer: every camera is clicked/hovered through its dot at every zoom.
  map.addLayer({
    id: 'camera-dots',
    type: 'circle',
    source: 'cameras',
    paint: {
      'circle-color': COLOR['primary-bright'],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, VALUE['--map-camera-dot-radius-min'], 10, VALUE['--map-camera-dot-radius-mid'], 14, VALUE['--map-camera-dot-radius-max']],
      'circle-stroke-width': VALUE['--map-camera-stroke-width'],
      'circle-stroke-color': COLOR['primary-deep'],
    },
  });

  // Directional cone icon
  map.addImage('cone', createConeImage());

  // Decorative overlay for directional cameras: fades in across zoom 11 -> 12.
  // Tuned by eye on the Greenville metro: at zoom 11 (the default statewide-ish
  // view) the cones pile onto neighboring dots and read as clutter, so they fade
  // to plain dots; by zoom 12 (panned into a town) they have room to breathe and
  // the facing direction becomes legible.
  // NO click/hover handlers here — a zero-opacity symbol is still
  // hit-queryable in MapLibre, and every directional camera also has a dot, so
  // binding both layers would open two popups (and fire analytics twice).
  map.addLayer({
    id: 'camera-cones',
    type: 'symbol',
    source: 'cameras',
    filter: ['get', 'hasDirection'],
    layout: {
      'icon-image': 'cone',
      'icon-size': 1.0,
      'icon-rotate': ['get', 'direction'],
      'icon-allow-overlap': true,
      'icon-rotation-alignment': 'map',
    },
    paint: {
      'icon-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 12, 1],
    },
  });

  bindCameraEvents(map);
}

export function removeCameraLayers(map: maplibregl.Map): void {
  cameraTeardowns.get(map)?.();
  cameraTeardowns.delete(map);

  for (const id of CAMERA_LAYER_IDS) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  if (map.hasImage('cone')) map.removeImage('cone');
  if (map.getSource('cameras')) map.removeSource('cameras');
}

// --- Map event handlers ---

function bindCameraEvents(map: maplibregl.Map): void {
  // Camera dot click -> popup (dots are the one interaction owner per camera)
  const onCameraClick = (e: maplibregl.MapLayerMouseEvent) => showCameraPopup(map, e);

  // Pointer cursor on interactive features
  const onEnter = () => { map.getCanvas().style.cursor = 'pointer'; };
  const onLeave = () => { map.getCanvas().style.cursor = ''; };

  map.on('click', 'camera-dots', onCameraClick);
  map.on('mouseenter', 'camera-dots', onEnter);
  map.on('mouseleave', 'camera-dots', onLeave);

  cameraTeardowns.set(map, () => {
    map.off('click', 'camera-dots', onCameraClick);
    map.off('mouseenter', 'camera-dots', onEnter);
    map.off('mouseleave', 'camera-dots', onLeave);
  });
}
