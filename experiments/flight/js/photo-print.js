// What happens in the finder after the shutter: two blades close, the light
// comes back, and the exposure slides out as a print on its way to the
// gallery. It never takes input, and any movement hurries it along.
const settle = 260, starStep = 135, hold = 620, glance = 200, flight = 430;

export function makePrint({ host, target, reduced, cue, rumble, later = setTimeout, stop = clearTimeout }) {
  const $ = id => document.getElementById(id);
  const paper = $('photo-print'), picture = $('photo-print-image'), stamps = [...$('photo-print-stars').children];
  const curtain = $('photo-curtain'), flash = $('photo-flash');
  let timers = [], running = null, token = 0, readyAt = Infinity;

  function clear() {
    token++;
    timers.forEach(stop);
    timers = [];
    readyAt = Infinity;
    running?.cancel();
    running = null;
    paper.hidden = true;
  }
  function shutter() {
    if (reduced.matches || !curtain.animate) return;
    const [top, bottom] = curtain.children;
    for (const [blade, away] of [[top, '-101%'], [bottom, '101%']]) blade.animate([
      { transform: `translateY(${away})` },
      { transform: 'translateY(0)', offset: .3, easing: 'ease-in' },
      { transform: 'translateY(0)', offset: .46 },
      { transform: `translateY(${away})`, easing: 'ease-out' },
    ], { duration: 235 });
    flash.animate([{ opacity: 0 }, { opacity: 0, offset: .28 }, { opacity: .38, offset: .36 }, { opacity: 0 }],
      { duration: 420, easing: 'ease-out' });
  }
  function develop(source) {
    const scale = Math.min(1, 720 / Math.max(source.width, source.height));
    picture.width = Math.max(1, Math.round(source.width * scale));
    picture.height = Math.max(1, Math.round(source.height * scale));
    picture.getContext('2d').drawImage(source, 0, 0, picture.width, picture.height);
  }
  function wait(delay, run) {
    const now = token;
    timers.push(later(() => { if (now === token) run(); }, delay));
  }
  // Returns how long until the stars have landed, so a longer flourish can
  // follow them instead of covering them.
  function show(source, { stars = 0 } = {}) {
    clear();
    const still = reduced.matches || !paper.animate;
    develop(source);
    paper.dataset.stars = stars;
    paper.hidden = false;
    delete paper.dataset.rejected;
    stamps.forEach((stamp, i) => { stamp.textContent = i < stars ? '★' : '☆'; stamp.className = i < stars && !still ? 'waiting' : ''; });
    $('photo-print-stars').hidden = !stars;
    const landed = stars ? settle + stars * starStep + 60 : settle;
    for (let i = 0; i < stars; i++) wait(settle + i * starStep, () => {
      stamps[i].className = 'landed';
      cue?.('star' + (i + 1));
      rumble?.('star');
    });
    if (still) {
      wait(1150, clear);
      return landed;
    }
    wait(90, () => cue?.('wind'));
    const from = paper.getBoundingClientRect(), frame = host.getBoundingClientRect();
    const open = Math.max(frame.width / from.width, frame.height / from.height);
    running = paper.animate([
      { transform: `translate(-50%,-50%) scale(${open})`, opacity: .2 },
      { transform: 'translate(-50%,-50%) scale(.965) rotate(-3.1deg)', opacity: 1, offset: .72, easing: 'ease-out' },
      { transform: 'translate(-50%,-50%) scale(1) rotate(-2.2deg)', opacity: 1 },
    ], { duration: settle, delay: 70, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' });
    readyAt = performance.now() + landed + glance;
    wait(landed + hold, file);
    return landed;
  }
  function file() {
    if (readyAt === Infinity) return;
    readyAt = Infinity;
    // Measure now. The gallery button moves aside while a field slip is open.
    const start = paper.getBoundingClientRect(), end = target.getBoundingClientRect();
    const x = end.left + end.width / 2 - start.left - start.width / 2;
    const y = end.top + end.height / 2 - start.top - start.height / 2;
    const size = Math.max(.08, end.width / start.width);
    running?.cancel();
    running = paper.animate([
      { transform: 'translate(-50%,-50%) scale(1) rotate(-2.2deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${x * .42}px),calc(-50% + ${y * .3}px)) scale(${.45 + size * .5}) rotate(4deg)`, opacity: 1, offset: .5 },
      { transform: `translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) scale(${size}) rotate(0deg)`, opacity: .35 },
    ], { duration: flight, easing: 'cubic-bezier(.5,.05,.7,1)', fill: 'both' });
    const now = token;
    running.onfinish = () => {
      if (now !== token) return;
      clear();
      cue?.('file');
      target.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }, { transform: 'scale(1)' }], { duration: 210, easing: 'ease-out' });
    };
  }
  return {
    shutter, show, clear,
    // The player is already looking for the next picture.
    hurry() { if (performance.now() >= readyAt) file(); },
    reject() {
      if (paper.hidden) return;
      clear();
      cue?.('miss');
      rumble?.('miss');
    },
  };
}
