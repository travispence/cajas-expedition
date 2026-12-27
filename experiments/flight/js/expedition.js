import { Vector3 } from '../vendor/three.module.js';
import { LOOKOUT_LANDING_RADIUS } from './condor-handoff.js';
import {
  advanceProgress,
  checkpointProgress,
  createProgress,
  loadProgress,
  saveProgress,
} from './expedition-progress.js';
import { AIR, bearing, distance, EVENING, followHike, HIKE, makeHike, STOPS } from './expedition-route.js';
import { parseSkyDate, skyTimeLabel } from './night-sky.js';
import { wrapAngle } from './motion.js';

const ORDER = ['toreadora', 'unidas', 'photo', 'ridge', 'lookout', 'sky'];
const COPY = {
  toreadora: ['Reach Toreadora shore', 'Follow the trail down to the lake.'],
  unidas: ['Walk to Unidas', 'Follow the bends of Ruta 1 to the overlook.'],
  photo: ['Photograph Unidas', 'Frame the open water from the overlook.'],
  ridge: ['Cross Condor ridge', 'Take flight and cross the marked saddle.'],
  lookout: ['Reach the eastern lookout', 'Pass above the lookout to finish the traverse.'],
  sky: ['Observe Yacana', 'Land near the eastern lookout to see the dark llama in the Milky Way.'],
};
const eveningMs = parseSkyDate(EVENING);
const $ = (id) => document.getElementById(id);
const compass = (angle) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round((angle * 4) / Math.PI) + 8) % 8];
const metres = (n) => (n < 1000 ? Math.round(n) + ' m' : (n / 1000).toFixed(1) + ' km');
const pos = new Vector3();

export function createExpedition({
  world,
  rawRoutes,
  pilot,
  camera,
  pause,
  place,
  launch,
  landAtLookout,
  showCamera,
  night,
  leaveNight,
  skyState,
  canObserve,
  notice,
  sceneTime,
  canResumeFreeExplore = () => false,
  enterFreeExplore = () => {},
  presentMenu,
  walkingHint,
}) {
  const hike = makeHike(rawRoutes),
    first = hike.points[0],
    lake = world.lakes[257];
  const book = $('journey-book'),
    confirm = $('journey-restart'),
    objectiveAction = $('journey-action'),
    mapObjective = $('map-objective');
  const loaded = loadProgress();
  let lastPersisted = loaded.progress;
  let progress = loaded.progress,
    storageStatus = loaded.status;
  let active = false,
    following = null,
    evening = false,
    dirty = false,
    lastSave = 0;
  let activation = 0;
  const viewHeading = () => following?.viewHeading ?? pilot.heading;
  let lastStage = null,
    lastAction = '',
    aim = null;
  const stage = () => ORDER[progress?.completed.length || 0];
  const isHike = () => ['toreadora', 'unidas'].includes(stage());
  function pose() {
    const { x, y, z, pitch, mode } = pilot;
    const result = { x, y, z, heading: viewHeading(), pitch, mode };
    if (evening) result.sceneTime = skyState().time;
    return result;
  }
  function write(replaceExisting = false) {
    if (!progress) return;
    const ok = saveProgress(progress, undefined, { replaceExisting, expected: lastPersisted });
    if (ok) {
      lastPersisted = progress;
      storageStatus = 'ok';
    } else {
      const latest = loadProgress();
      const changed = latest.status === 'ok' && JSON.stringify(latest.progress) !== JSON.stringify(lastPersisted);
      const status = changed ? 'changed' : 'unavailable';
      if (status !== storageStatus) notice(changed ? 'Another tab saved this expedition. Open the journal to continue it.' :
        'Session only. This browser could not save your expedition.');
      storageStatus = status;
    }
    lastSave = performance.now();
    dirty = false;
  }
  function flush() {
    if (!active) return;
    const here = pose();
    if (!dirty && here.sceneTime === progress.pose?.sceneTime) return;
    if (here.mode === 'walk' && world.sampleWater(here.x, here.z)) return;
    progress = checkpointProgress(progress, here);
    write();
  }
  function stopFollowing() {
    if (!following) return;
    // A manual step should go where the player was looking.
    pilot.heading = viewHeading();
    following = null;
    // Manual movement can make shore actions available on the very next
    // frame. Keep the walking prompt in sync with that handoff.
    refresh();
  }
  function ground(point, heading = bearing(first, hike.at(12))) {
    return {
      x: point.x,
      z: point.z,
      y: world.sampleHeight(point.x, point.z) + 1.85,
      heading,
      pitch: -0.04,
      mode: 'walk',
    };
  }
  function arrival() {
    const toreadora = world.lakes[197];
    return { ...ground(first, bearing(first, { x: toreadora.worldX, z: toreadora.worldZ })), pitch: 0.17 };
  }
  function fallback() {
    switch (stage()) {
      case 'unidas':
        return ground(hike.at(HIKE.discovery));
      case 'photo':
      case 'ridge':
        return ground(hike.end, bearing(hike.end, { x: lake.worldX, z: lake.worldZ }));
      case 'lookout':
        return {
          ...ground(AIR[0], bearing(AIR[0], AIR[1])),
          mode: 'flight',
          y: world.sampleHeight(AIR[0].x, AIR[0].z) + 140,
        };
      case 'sky':
        return ground(AIR[1]);
      default:
        return arrival();
    }
  }
  function safe(saved) {
    if (!saved || Math.abs(saved.x - (world.centerX ?? 0)) > world.width / 2 - 65 || Math.abs(saved.z) > world.depth / 2 - 65)
      return fallback();
    if (saved.mode === 'flight') {
      if (isHike() || stage() === 'photo') return fallback();
      if (stage() === 'sky' && saved.sceneTime) return { ...fallback(), sceneTime: saved.sceneTime };
      return { ...saved, y: Math.max(world.sampleHeight(saved.x, saved.z) + 30, saved.y) };
    }
    if (world.sampleWater(saved.x, saved.z)) return fallback();
    const slope =
      Math.hypot(
        world.sampleHeight(saved.x + 1, saved.z) - world.sampleHeight(saved.x - 1, saved.z),
        world.sampleHeight(saved.x, saved.z + 1) - world.sampleHeight(saved.x, saved.z - 1),
      ) / 2;
    if (slope > 1.48) return fallback();
    return { ...saved, y: world.sampleHeight(saved.x, saved.z) + 1.85 };
  }
  function award(id, details) {
    const next = advanceProgress(progress, id, pose(), details);
    if (next === progress) return false;
    if (id === 'toreadora' && following?.direction === -1) {
      Object.assign(following, { index: hike.nearest(pilot).next, direction: 1, join: null });
    }
    progress = next;
    write();
    refresh();
    return true;
  }
  function leave(message) {
    if (!active) return;
    flush();
    stopFollowing();
    active = false;
    if (evening) {
      evening = false;
      leaveNight();
    }
    refresh();
    if (message) notice(message);
  }
  function openBook(page='journal') {
    // During a pause the simulation clock stops in app.js. Keep cruise
    // and auto-walk intact until a different activity is chosen.
    if (page==='journal') {
      pause();
      stopFollowing();
    }
    flush();
    if (storageStatus === 'changed') {
      leave();
      const latest = loadProgress();
      progress = lastPersisted = latest.progress;
      storageStatus = latest.status;
    }
    renderBook();
    if (presentMenu) { presentMenu(page);return; }
    if (!book.open) {
      $('book-continue').autofocus = !$('book-continue').hidden;
      $('book-start').autofocus = $('book-continue').hidden;
      book.showModal();
    }
  }
  function renderBook() {
    const done = !!progress && !stage(),
      mid = !!progress && !done;
    $('book-title').textContent = done
      ? 'Expedition complete'
      : progress
        ? 'Toreadora to Unidas'
        : 'From the shore to the sky';
    $('book-description').textContent = done
      ? 'Two lakes, a ridge crossing and an evening with Yacana. Your field journal records the outing.'
      : mid
        ? 'Next · ' + COPY[stage()][0]
        : 'Walk from Toreadora to Unidas, photograph the lake, then take flight above the trail.';
    $('book-itinerary').hidden = mid;
    const list = $('book-entries');
    list.replaceChildren();
    for (const entry of progress?.journal || []) {
      const li = document.createElement('li');
      li.textContent = STOPS[entry.id];
      if (entry.id === 'toreadora' || entry.id === 'unidas') {
        const fact = document.createElement('small');
        fact.textContent = entry.id === 'toreadora'
          ? '29.2 m at its deepest · about 2.19 million m³ of water.'
          : '10.2 m at its deepest · about a third of Toreadora’s depth.';
        li.append(fact);
      }
      if (entry.id === 'photo' || entry.id === 'sky') {
        const small = document.createElement('small');
        const date = skyTimeLabel.format(new Date(entry.sceneTime));
        small.textContent =
          entry.id === 'photo' ? entry.fileName + ' · ' + entry.atmosphere + ' · ' + date : date + ' · Cajas';
        li.append(small);
      }
      list.append(li);
    }
    list.hidden = !list.children.length;
    const resumeFree = canResumeFreeExplore();
    const start = $('book-start'), explore = $('book-free');
    start.textContent = progress ? 'Start again' : 'Start guided expedition';
    // Continue a saved trip first. Keep restart last and behind confirmation.
    const preferFree = resumeFree || !!progress;
    if (preferFree) $('play-choices').append(start);
    else explore.before(start);
    start.classList.toggle('book-primary', !mid && !preferFree);
    explore.classList.toggle('book-primary', !mid && preferFree);
    $('book-continue').hidden = !mid;
    $('book-continue').textContent = active ? 'Back to expedition' : 'Continue expedition';
    $('book-recover').hidden = !active || done;
    const freeExploreLabel = resumeFree ? 'Resume Free Explore' : 'Free Explore';
    explore.textContent = active ? 'Leave for Free Explore' : freeExploreLabel;
    const status = $('book-status');
    const messages = {
      invalid: 'The stored run could not be read. You can start again or explore.',
      unsupported: 'This save belongs to a different expedition version.',
      unavailable: 'Session only. Progress will last until this page closes.',
    };
    status.textContent = messages[storageStatus] || '';
    status.hidden = !status.textContent;
  }
  function activate(saved) {
    if (book.open) book.close();
    active = true;
    activation++;
    lastStage = null;
    const next = safe(saved);
    place(next);
    if (stage() === 'sky' && next.sceneTime) enterEvening(Date.parse(next.sceneTime));
    refresh();
  }
  function start(replace = false, focusObjective = false) {
    leave();
    const initial = arrival();
    progress = createProgress(initial, progress);
    write(replace);
    activate(initial);
    if (focusObjective) objectiveAction.focus({ preventScroll: true });
  }
  function enterEvening(at = eveningMs) {
    stopFollowing();
    pause();
    evening = true;
    night(at);
    dirty = true;
    flush();
    refresh();
  }
  function landForEvening() {
    if (pilot.mode === 'walk') {
      if (distance(pilot, AIR[1]) <= LOOKOUT_LANDING_RADIUS + 1) enterEvening();
      else notice('Return to the eastern lookout to begin the evening observation.');
      return;
    }
    const request = activation;
    landAtLookout(AIR[1], () => {
      if (active && request === activation && stage() === 'sky' && pilot.mode === 'walk') enterEvening();
    });
  }
  function toggleFollow() {
    if (following) {
      stopFollowing();
      return;
    }
    const near = hike.nearest(pilot);
    if (near.distance > 80) {
      notice('Return to the marked trail or use Return to checkpoint in the journal.');
      return;
    }
    const backToShore = stage() === 'toreadora' && near.s > HIKE.discovery + 20;
    following = {
      viewHeading: pilot.heading,
      freeLook: false,
      index: near.next - (backToShore ? 1 : 0),
      direction: backToShore ? -1 : 1,
      join: near.distance > 0.05 ? near : null,
    };
  }
  function takePhoto(quiet = false) {
    if (pilot.mode !== 'walk' || distance(pilot, hike.end) > 32) {
      if (!quiet) notice('Move closer to the Unidas overlook.');
      return false;
    }
    showCamera({ name: 'Unidas', x: lake.worldX, y: lake.worldY + 0.3, z: lake.worldZ });
    return true;
  }
  function action() {
    if (!active) return;
    if (isHike()) toggleFollow();
    else if (stage() === 'photo') takePhoto();
    else if (stage() === 'ridge' || stage() === 'lookout') launch(stage() === 'ridge' ? AIR[0] : AIR[1]);
    else if (stage() === 'sky') {
      if (!evening) landForEvening();
      else if (!canObserve()) enterEvening(Date.parse(skyState().time) || eveningMs);
      else if (award('sky', { figure: 'yacana', sceneTime: skyState().time })) {
        openBook();
      }
    }
    refresh();
  }
  function photographed(fileName, subject) {
    if (active && stage() === 'photo' && subject?.name === 'Unidas' && distance(pilot, hike.end) <= 32) {
      const { time, atmosphere } = sceneTime();
      if (
        award('photo', {
          subject: 'unidas',
          fileName,
          location: { x: pilot.x, z: pilot.z },
          sceneTime: time,
          atmosphere,
        })
      ) {
        notice('Photograph saved · Unidas added to your journal.');
      }
    }
  }
  function moved() {
    if (!active) return;
    dirty = true;
    const id = stage();
    if (isHike() && pilot.mode === 'walk') {
      if (id === 'toreadora' && distance(pilot, hike.at(HIKE.discovery)) < 24) award(id);
      if (id === 'unidas' && distance(pilot, hike.end) < 3) {
        stopFollowing();
        award(id);
        notice('Unidas overlook · Open the field camera.');
      }
    } else if (pilot.mode === 'flight' && pilot.cruising) {
      const gate = AIR.find((g) => g.id === id);
      if (gate && distance(pilot, gate) < gate.radius && award(id)) {
        if (id === 'lookout') {
          pause();
          notice('Lookout reached. Choose Land to descend to the evening observation.');
        } else notice('Ridge crossed · Turn toward the eastern lookout.');
      }
    }
    if (performance.now() - lastSave > 4000) flush();
  }
  // The path has some very short segments. Look eight metres ahead
  // so the camera turns smoothly through a series of small bends.
  function trailHeading() {
    const next = following.join || hike.points[following.index];
    const ahead = 8 - distance(pilot, next);
    const target = ahead > 0 ? hike.at(next.s + following.direction * ahead) : next;
    return distance(pilot, target) > 0.1 ? bearing(pilot, target) : pilot.heading;
  }
  function guided(dt, running) {
    if (!following) return false;
    if (!followHike(pilot, dt, world, hike, following, running)) {
      stopFollowing();
      if (pilot.walkingBlocked) notice('The trail is obstructed here. Walk around the obstacle and rejoin.');
    } else if (!following.freeLook) {
      const delta = wrapAngle(trailHeading() - following.viewHeading);
      following.viewHeading = wrapAngle(following.viewHeading + delta * (1 - Math.exp(-6 * dt)));
    }
    return true;
  }
  function target() {
    if (isHike()) {
      const near = hike.nearest(pilot);
      const stop = stage() === 'toreadora' ? HIKE.discovery : hike.end.s;
      return {
        point: near.distance > 12 ? near : hike.at(Math.min(stop, near.s + 24)),
        destination: hike.at(stop),
        remaining: near.distance + Math.abs(stop - near.s),
        label: 'Trail',
      };
    }
    if (stage() === 'photo') return { point: hike.end, label: 'Overlook' };
    if (stage() === 'sky' && !evening) return { point: AIR[1], label: 'Lookout' };
    if (stage() === 'ridge' || stage() === 'lookout')
      return {
        point: stage() === 'ridge' ? AIR[0] : AIR[1],
        label: stage() === 'ridge' ? 'Ridge' : 'Lookout',
      };
    return null;
  }
  function refresh() {
    document.body.dataset.journey = active ? 'active' : 'free';
    const id = active ? stage() : null;
    $('journey-strip').hidden = !id;
    mapObjective.hidden = !id;
    const marker = $('journey-marker');
    marker.hidden = true;
    if (!id) {
      if (mapObjective.textContent) mapObjective.textContent = '';
      aim = null;
      return;
    }
    aim = target();
    const [title, hint] = COPY[id];
    if (lastStage !== id) {
      $('journey-checkpoint').hidden = !(lastStage === 'toreadora' && id === 'unidas');
      $('journey-title').textContent = title;
      $('journey-hint').textContent = hint;
      mapObjective.textContent = 'Next: ' + title;
      $('journey-step').textContent =
        id === 'ridge' || id === 'lookout'
          ? 'Condor traverse'
          : id === 'sky'
            ? 'Evening sky'
            : isHike()
              ? 'Toreadora — Unidas'
              : 'Field journal';
      lastStage = id;
    }
    let actionLabel;
    if (isHike()) actionLabel = following ? 'Stop walking' : 'Follow trail';
    else if (id === 'photo') actionLabel = 'Open field camera';
    else if (id === 'sky')
      actionLabel = !evening ? 'Land · 15 Jun 2026, 20:30' : canObserve() ? 'Record Yacana' : 'Find Yacana';
    else
      actionLabel =
        pilot.mode !== 'flight' ? 'Take flight' : id === 'ridge' ? 'Fly toward ridge' : 'Fly toward lookout';
    if (actionLabel !== lastAction) {
      objectiveAction.textContent = actionLabel;
      lastAction = actionLabel;
    }
    if (isHike()) {
      const instruction = following || id === 'toreadora' ? walkingHint(!!following, following?.freeLook) : hint;
      const hintElement = $('journey-hint');
      if (hintElement.textContent !== instruction) hintElement.textContent = instruction;
    }
    if (id === 'sky')
      $('journey-hint').textContent = evening
        ? 'In Quechua accounts from Peru, Alpha and Beta Centauri mark the dark llama’s eyes.'
        : hint;
    if (!aim) {
      $('journey-distance').textContent = '';
      return;
    }
    const d = distance(pilot, aim.point);
    const targetHeight = world.sampleHeight(aim.point.x, aim.point.z);
    const air = pilot.mode === 'flight' && (id === 'ridge' || id === 'lookout');
    $('journey-distance').textContent = isHike()
      ? metres(aim.remaining) + (id === 'toreadora' ? ' to checkpoint' : ' to Unidas')
      : metres(d) + ' · ' + compass(bearing(pilot, aim.point));
    if (air) {
      const altitude = Math.round((targetHeight + world.baseElevation + 100) / 10) * 10;
      $('journey-hint').textContent = 'Aim above ' + altitude.toLocaleString() + ' m at the marker.';
    }
    pos.set(aim.point.x, targetHeight + (air ? 110 : 2.3), aim.point.z).project(camera);
    if (Math.abs(pos.x) < 0.9 && Math.abs(pos.y) < 0.72 && Math.abs(pos.z) < 1 && d > 4) {
      marker.style.left = 50 + pos.x * 50 + '%';
      marker.style.top = 50 - pos.y * 50 + '%';
      marker.lastElementChild.textContent = aim.label;
      marker.hidden = false;
    }
  }
  function drawMap(ctx, width, depth) {
    if (!active) return;
    const px = (x) => ((x - (world.centerX??0)) / width + 0.5) * ctx.canvas.width,
      py = (z) => (z / depth + 0.5) * ctx.canvas.height;
    ctx.save();
    ctx.strokeStyle = '#ffdf8b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    hike.points.forEach((p, i) => {
      if (i) ctx.lineTo(px(p.x), py(p.z));
      else ctx.moveTo(px(p.x), py(p.z));
    });
    ctx.stroke();
    if (aim) {
      const destination = aim.destination ?? aim.point;
      const x = px(destination.x), z = py(destination.z), radius = 12;
      ctx.beginPath();
      ctx.moveTo(x, z - radius);
      ctx.lineTo(x + radius, z);
      ctx.lineTo(x, z + radius);
      ctx.lineTo(x - radius, z);
      ctx.closePath();
      ctx.strokeStyle = '#182c26';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#ffdf8b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  $('journal-open').addEventListener('click', () => openBook());
  objectiveAction.addEventListener('click', () => {
    const walking = isHike();
    action();
    if (!walking) objectiveAction.blur();
  });
  $('book-start').addEventListener('click', (event) => {
    if (progress || ['invalid', 'unsupported'].includes(storageStatus)) {
      $('restart-detail').textContent = progress
        ? 'Your discoveries stay in the field journal.'
        : 'Starting again replaces the unreadable saved run.';
      confirm.showModal();
    } else start(false, event.detail === 0);
  });
  confirm.addEventListener('close', () => {
    const value = confirm.returnValue;
    confirm.returnValue = '';
    if (value === 'start') start(true);
  });
  $('book-continue').addEventListener('click', () => {
    if (active) book.close();
    else activate(progress.pose);
  });
  $('book-recover').addEventListener('click', () => {
    stopFollowing();
    activate(fallback());
    dirty = true;
    flush();
  });
  $('book-free').addEventListener('click', () => {
    const leavingGuided = active;
    leave();
    book.close();
    enterFreeExplore({ leavingGuided });
  });
  book.addEventListener('close', () => {
    if (active && !stage()) leave();
  });
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
  });
  return {
    action,
    openBook,
    stopFollowing,
    moved,
    guided,
    refresh,
    drawMap,
    photographed,
    openObjectiveCamera: () => active && stage() === 'photo' && takePhoto(true),
    flush,
    leave,
    preview: () => place(arrival()),
    get active() {
      return active;
    },
    get following() {
      return !!following;
    },
    get viewHeading() {
      return viewHeading();
    },
    lookAlongTrail(yaw) {
      if (!following || !yaw) return;
      following.freeLook = true;
      following.viewHeading = wrapAngle(following.viewHeading + yaw);
    },
    faceTrail() {
      if (!following) return;
      following.freeLook = false;
      following.viewHeading = trailHeading();
    },
    get inBook() {
      return book.open || confirm.open;
    },
    allows(mode) {
      return (
        !active ||
        (mode === 'walk' && (isHike() || stage() === 'photo' || stage() === 'sky')) ||
        (mode === 'flight' && ['ridge', 'lookout', 'sky'].includes(stage()))
      );
    },
    diagnostics: () => ({
      active,
      next: stage() ?? null,
      completed: [...(progress?.completed || [])],
      journal: structuredClone(progress?.journal || []),
      savedPose: progress?.pose ? { ...progress.pose } : null,
      following: !!following,
      evening,
      storage: storageStatus,
      aim: aim ? { ...aim.point } : null,
    }),
  };
}
