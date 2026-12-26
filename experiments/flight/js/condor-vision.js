import * as THREE from '../vendor/three.module.js';

// Procedural coats animate in their own vertex shader. Reuse the shadow
// caster’s deformation on one opaque surface, skipping the instanced fur.
const coats = new WeakMap();
function animalSurface(visual) {
  const base = visual.animal?.render?.base;
  if (!base?.customDepthMaterial) return visual.object;
  let surface = coats.get(base);
  if (!surface) {
    const material = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false });
    material.allowOverride = false;
    material.onBeforeCompile = base.customDepthMaterial.onBeforeCompile;
    material.customProgramCacheKey = () => 'condor-vision-coat';
    surface = new THREE.Mesh(base.geometry, material);
    surface.frustumCulled = false;
    base.geometry.addEventListener('dispose', () => material.dispose());
    coats.set(base, surface);
  }
  surface.matrixWorld.copy(base.matrixWorld);
  return surface;
}

// Use the live rigs, including their animated wings and skeletons. The player,
// water wakes, flowering shrubs and debug geometry never enter the silhouette.
export function* visionSubjects({ wildlife, fauna, lagoon }) {
  if (wildlife?.enabled) {
    for (const bird of wildlife.visibleBirds()) {
      yield {
        objects: [bird.model.group],
        center: new THREE.Vector3(bird.x, bird.y + (bird.model.restBodyY || 0), bird.z),
        radius: bird.isSoarer ? 1.8 : Math.max(bird.sp.halfSpan, bird.sp.length),
      };
    }
  }
  for (const animal of fauna?.enabled === false ? [] : fauna?.animals ?? []) {
    if (animal.removed || animal.providerId === 'placeholder' || !animal.visual.object.visible) continue;
    yield {
      objects: [animalSurface(animal.visual)],
      center: new THREE.Vector3(animal.x, animal.y + animal.profile.body * .4, animal.z),
      radius: animal.profile.body,
    };
  }
  yield* lagoon.photoTargets();
}

// Reveal wildlife in long grass but keep intervening ridges opaque.
export function behindRidge(eye, center, radius, sampleHeight) {
  const dx = center.x - eye.x, dz = center.z - eye.z;
  const steps = Math.min(32, Math.ceil(Math.hypot(dx, dz) / 5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const top = eye.y + (center.y + radius * .5 - eye.y) * t;
    if (sampleHeight(eye.x + t * dx, eye.z + t * dz) > top + .4) return true;
  }
  return false;
}

function silhouettePass() {
  // Borrow the matrices from the completed world draw. These references are
  // only a render list, so never reparent or update the original scene nodes.
  const mask = new THREE.Scene();
  mask.matrixWorldAutoUpdate = false;
  mask.background = new THREE.Color(0);
  mask.overrideMaterial = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const target = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RedFormat, depthBuffer: false,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });

  // A few lit pixels keep distant birds from vanishing between samples.
  const dots = new THREE.BufferGeometry();
  const points = new THREE.Points(dots, new THREE.ShaderMaterial({
    uniforms: { diameter: { value: 6 } },
    vertexShader: `
      uniform float diameter;
      void main() {
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
        gl_PointSize = diameter;
      }`,
    fragmentShader: `
      void main() {
        if (distance(gl_PointCoord, vec2(.5)) > .5) discard;
        gl_FragColor = vec4(1.);
      }`,
  }));
  points.material.allowOverride = false;
  points.material.toneMapped = false;
  points.frustumCulled = false;
  const small = [];

  // Sample the same mask at several scales for a narrow light rim and diffuse
  // amber glow. A cool veil above the terrain keeps the rim legible on pale
  // sky and bright water while preserving the animal's own markings.
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true,
    uniforms: { silhouettes: { value: target.texture }, scale: { value: 1 } },
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D silhouettes;
      uniform float scale;
      varying vec2 screen;
      void main() {
        float lod = log2(scale);
        float body = textureLod(silhouettes, screen, .32).r;
        float edge = textureLod(silhouettes, screen, 1.65 + lod).r;
        float soft = textureLod(silhouettes, screen, 3.0 + lod).r;
        float halo = textureLod(silhouettes, screen, 4.4 + lod).r;
        // Compare outside coverage on the body and inside coverage off it.
        // Interpolating the two keeps the rim solid at half-covered pixels.
        float rim = smoothstep(.075, .38, mix(edge, 1. - edge, body));
        float glow = clamp(1.05 * soft + .91 * halo, 0., .8) * (1. - body);
        float shade = .29 + .16 * smoothstep(.22, .72, length(screen - .5));
        vec4 ink = mix(vec4(.025, .12, .145, shade), vec4(1., .72, .22, .18), body);
        ink = mix(ink, vec4(1., .61, .09, .86), glow);
        gl_FragColor = mix(ink, vec4(1., .955, .58, .99), rim);
      }`,
  }));
  veil.frustumCulled = false;

  function draw(renderer, camera) {
    const scale = THREE.MathUtils.clamp(renderer.domElement.width / innerWidth, 1, 1.5);
    target.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale));
    veil.material.uniforms.scale.value = scale;
    if (small.length) {
      let position = dots.getAttribute('position');
      if (!position || position.array.length < small.length) {
        dots.dispose();
        position = new THREE.Float32BufferAttribute(new Float32Array(Math.max(96, small.length)), 3);
        dots.setAttribute('position', position);
      }
      position.array.set(small);
      position.needsUpdate = true;
      dots.setDrawRange(0, small.length / 3);
      points.material.uniforms.diameter.value = 6 * scale;
      mask.children.push(points);
    }
    const clear = renderer.autoClear, reset = renderer.info.autoReset;
    const previous = renderer.getRenderTarget();
    try {
      renderer.info.autoReset = false;
      renderer.setRenderTarget(target);
      renderer.render(mask, camera);
      renderer.setRenderTarget(previous);
      renderer.autoClear = false;
      renderer.render(veil, camera);
    } finally {
      renderer.autoClear = clear;
      renderer.info.autoReset = reset;
      renderer.setRenderTarget(previous);
      mask.children.length = small.length = 0;
    }
  }
  return { draw, objects: mask.children, small };
}

export function createCondorVision(renderer, world, sources) {
  const pass = renderer.isSoftwareRenderer ? null : silhouettePass();
  const local = new THREE.Vector3();
  return camera => {
    const ctx = renderer.context;
    if (!pass) {
      ctx.save();
      ctx.fillStyle = 'rgba(6,31,37,.3)';
      ctx.fillRect(0, 0, renderer.width, renderer.height);
    }
    for (const {center, radius, objects} of visionSubjects(sources)) {
      local.copy(center).applyMatrix4(camera.matrixWorldInverse);
      const depth = -local.z;
      if (depth <= camera.near) continue;
      const pixels = radius * innerHeight * camera.projectionMatrix.elements[5] / (2 * depth);
      local.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(local.x) > 1 + 2*pixels/innerWidth || Math.abs(local.y) > 1 + 2*pixels/innerHeight || local.z > 1) continue;
      if (behindRidge(camera.position, center, radius, world.sampleHeight)) continue;
      if (pass) {
        pass.objects.push(...objects);
        if (pixels < 11) pass.small.push(center.x, center.y, center.z);
      } else {
        // Canvas displays lagoon teals only. Follow each bird at its projected size.
        const x = (local.x + 1) * renderer.width/2, y = (1 - local.y) * renderer.height/2;
        const r = Math.max(15, pixels * 1.5) * renderer.height/innerHeight;
        const glow = ctx.createRadialGradient(x,y,0,x,y,r);
        glow.addColorStop(0, pixels < 8 ? '#fff6a6' : '#ffd55b42');
        glow.addColorStop(.45, '#ffda67b0');
        glow.addColorStop(1, '#ff9f1000');
        ctx.fillStyle = glow;
        ctx.fillRect(x-r,y-r,2*r,2*r);
      }
    }
    if (pass) pass.draw(renderer, camera);
    else ctx.restore();
  };
}
