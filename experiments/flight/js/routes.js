import * as THREE from '../vendor/three.module.js';
import { makeTrailSurface } from './trail-surface.js';

const STYLES = {
  osm: { color: '#74e5df', width: 2.5, dash: [5, 5], meshWidth: .87, lift: .50 },
  etapa: { color: '#ffcb62', width: 3.5, dash: [], meshWidth: 1.26, lift: .85 },
};

function routeMaterial(style, selected, lift) {
  const material = new THREE.MeshBasicMaterial({ color: style.color, toneMapped: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const dashed = style.dash.length > 0;
  material.onBeforeCompile = shader => {
    shader.vertexShader = `attribute vec3 routeOffset;
      attribute vec2 routeCoord;
      varying vec2 vRoute;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      // Leave the walkable tread visible at eye level. The wider elevated
      // guide is useful from a flight or across a valley.
      float range = distance(position, cameraPosition);
      float closeGuide = 1. - smoothstep(4., 56., range);
      float width = mix(1.15, 9.0, smoothstep(100., 4500., range));
      width = mix(width, .09, closeGuide);
      transformed.y -= closeGuide * ${lift - .09};
      transformed += routeOffset * width * ${style.meshWidth * (selected ? 1.35 : 1)};
      vRoute = routeCoord;
    `);
    shader.fragmentShader = 'varying vec2 vRoute;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      ${dashed ? 'if (mod(vRoute.y, 45.0) >= 29.0) discard;' : ''}
      float edge = smoothstep(0.57, 0.82, abs(vRoute.x));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.021, 0.018), edge);
    `);
  };
  material.customProgramCacheKey = () => `cajas-route-${style.color}-${selected}`;
  return material;
}

function makeRibbon(lines, world, source, selected = false) {
  const style = STYLES[source];
  const lift = style.lift + (selected ? .35 : 0);
  const position = [], offset = [], coords = [], indices = [];
  for (const line of lines) {
    const samples = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1], [nx, nz] = line[i];
      const length = Math.hypot(nx - x, nz - z);
      if (length < .01) continue;
      const steps = Math.ceil(length / 1.5);
      for (let j = 1; j <= steps; j++) samples.push([x + (nx - x) * j / steps, z + (nz - z) * j / steps]);
    }
    let distance = 0;
    for (let i = 0; i < samples.length; i++) {
      const [x, z] = samples[i];
      const [px, pz] = samples[Math.max(i - 1, 0)], [nx, nz] = samples[Math.min(i + 1, samples.length - 1)];
      const span = Math.hypot(nx - px, nz - pz) || 1;
      const sx = (nz - pz) / span, sz = (px - nx) / span;
      const slope = (world.sampleHeight(x + sx, z + sz) - world.sampleHeight(x - sx, z - sz)) / 2;
      const h = world.sampleHeight(x, z) + lift;
      distance += Math.hypot(x - px, z - pz);
      const a = position.length / 3;
      for (const side of [-1, 1]) {
        position.push(x, h, z);
        offset.push(sx * side, slope * side, sz * side);
        coords.push(side, distance);
      }
      if (i) indices.push(a - 2, a - 1, a, a - 1, a + 1, a);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('routeOffset', new THREE.Float32BufferAttribute(offset, 3));
  geometry.setAttribute('routeCoord', new THREE.Float32BufferAttribute(coords, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 25;
  const mesh = new THREE.Mesh(geometry, routeMaterial(style, selected, lift));
  mesh.name = `${source === 'etapa' ? 'ETAPA route matches' : 'OSM trails'}${selected ? ' · selected' : ''}`;
  mesh.renderOrder = (source === 'etapa' ? 4 : 2) + Number(selected);
  return mesh;
}

function fitRoute(route) {
  const lengths = route.lines.map(line => {
    let length = 0;
    for (let i = 1; i < line.length; i++) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    return length;
  });
  const longest = Math.max(...lengths), line = route.lines[lengths.indexOf(longest)];
  let remaining = longest / 2;
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1], [ex, ez] = line[i];
    const length = Math.hypot(ex - x, ez - z);
    if (length && remaining <= length) {
      const fraction = remaining / length;
      return { ...route, x: x + (ex - x) * fraction, z: z + (ez - z) * fraction,
        heading: Math.atan2(ex - x, z - ez), length: lengths.reduce((sum, value) => sum + value, 0) };
    }
    remaining -= length;
  }
  return { ...route, x: line[0][0], z: line[0][1], heading: 0, length: 0 };
}

function groupNamedWays(features) {
  const groups = new Map();
  for (const feature of features) {
    const key = `${feature.kind}:${feature.name}`;
    const group = groups.get(key);
    if (group) group.lines.push(...feature.lines);
    else groups.set(key, { ...feature, lines: [...feature.lines] });
  }
  return [...groups.values()];
}

export function createRoutes(world, data, withMeshes) {
  const { nx, ny, cell, bounds } = world.meta;
  if (data.grid.join() !== [nx, ny, cell, ...bounds].join()) throw new Error('The route data does not match the Cajas terrain grid.');
  const osm = groupNamedWays(data.osm).map(route => fitRoute({ ...route, source: 'osm' }));
  const etapa = data.etapa.map(route => fitRoute({ ...route, source: 'etapa' }));
  const etapaExtras = etapa.filter(route => route.extraLines.length).map(route => ({ ...route, lines: route.extraLines }));
  const group = new THREE.Group(), meshes = new Map();
  group.name = 'Hiking routes';
  const lines = { osm: data.network.flatMap(way => way.lines), etapa: etapa.flatMap(route => route.lines) };
  let settings, selected, selection, previousRoute;
  function showSelection() {
    const visible = withMeshes && settings?.guides && selected && settings[selected.source];
    if (selection) selection.visible = Boolean(visible);
    if (visible && selected !== previousRoute) {
      if (selection) {
        group.remove(selection); selection.geometry.dispose(); selection.material.dispose();
      }
      selection = makeRibbon(selected.lines, world, selected.source, true);
      previousRoute = selected;
      group.add(selection);
    }
  }
  return {
    osm, etapa, lines, group,
    configure(next) {
      settings = next;
      // The Canvas renderer paints the same dirt paths into its local
      // ground texture. Keep routes that overlap OSM from widening it.
      if (!withMeshes) return [
        ...(settings.osm ? data.network : []),
        ...(settings.etapa ? (settings.osm ? etapaExtras : etapa) : []),
      ];
      world.groundFit?.field?.showTrails(next);
      for (const mesh of meshes.values()) mesh.visible = false;
      function show(key, build) {
        if (!meshes.has(key)) {
          const mesh = build();
          meshes.set(key, mesh); group.add(mesh);
        }
        meshes.get(key).visible = true;
      }
      if (settings.guides) {
        if (settings.osm) show('osm-guide', () => makeRibbon(lines.osm, world, 'osm'));
        if (settings.etapa) show('etapa-guide', () => makeRibbon(lines.etapa, world, 'etapa'));
      } else {
        if (settings.osm) show('osm-surface', () => makeTrailSurface(data.network, world));
        if (settings.etapa) {
          if (!settings.osm) show('etapa-surface', () => makeTrailSurface(etapa, world));
          else if (etapaExtras.length) show('etapa-extra-surface', () => makeTrailSurface(etapaExtras, world));
        }
      }
      showSelection();
    },
    select(route) { selected = route; showSelection(); },
  };
}

export function drawRouteLines(ctx, lines, world, source, selected = false) {
  const style = STYLES[source], { width, height } = ctx.canvas;
  ctx.save();
  ctx.lineCap = style.dash.length ? 'butt' : 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(style.dash);
  ctx.beginPath();
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const [x, z] = line[i], mx = ((x - (world.centerX??0)) / world.width + .5) * width, my = (z / world.depth + .5) * height;
      if (i) ctx.lineTo(mx, my);
      else ctx.moveTo(mx, my);
    }
  }
  ctx.strokeStyle = '#152521'; ctx.lineWidth = style.width + (selected ? 5 : 1.8); ctx.stroke();
  ctx.strokeStyle = style.color; ctx.lineWidth = style.width + (selected ? 3 : 0); ctx.stroke();
  ctx.restore();
}
