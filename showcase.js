// Delegated events also serve the translated <main> installed by the site language switch.
document.addEventListener('change', event => {
  const form = event.target.closest('.sample-treatment');
  if (form) {
    form.querySelector('output').textContent = '';
    form.querySelector('.sample-action').disabled = !form.querySelector('input:checked');
  }
});
document.addEventListener('submit', event => {
  const form = event.target.closest('.sample-treatment');
  if (!form) return;
  event.preventDefault();
  const preset = form.querySelector('input:checked');
  const start = form.querySelector('select').selectedOptions[0];
  if (preset) form.querySelector('output').textContent = form.dataset.saved
    .replace('{name}', preset.value).replace('{date}', start.textContent);
});
document.addEventListener('input', event => {
  if (event.target.matches('.position-control input')) {
    event.target.closest('.cmp').style.setProperty('--position', event.target.value + '%');
  }
});

// Use the same localized inventory as the searchable support list. The static link
// also works offline or when a browser blocks JavaScript.
const inventories = new Map();
document.addEventListener('toggle', async event => {
  const group = event.target;
  if (!group.matches?.('.catalog-group[open]') || group.querySelector('ul')) return;
  const link = group.querySelector('a');
  const url = new URL(link.href);
  const id = url.hash.slice(1);
  url.hash = '';
  if (!inventories.has(url.href)) {
    inventories.set(url.href, fetch(url).then(async response => {
      if (!response.ok) throw new Error('Inventory unavailable');
      return new DOMParser().parseFromString(await response.text(), 'text/html');
    }).catch(() => { inventories.delete(url.href); }));
  }
  const source = await inventories.get(url.href);
  const items = source?.getElementById(id)?.querySelectorAll('.item-text');
  if (!group.isConnected || !items?.length || group.querySelector('ul')) return;
  const list = document.createElement('ul');
  for (const item of items) {
    const entry = document.createElement('li');
    entry.textContent = item.textContent;
    list.append(entry);
  }
  group.append(list);
}, true);

const routineSound = new Audio('routine-ding.wav');
routineSound.preload = 'none';
document.addEventListener('click', event => {
  if (!event.target.closest('.routine-audio')) return;
  stopCue();
  routineSound.currentTime = 0;
  routineSound.play().catch(() => {});
});

// A finger or mouse moves the overlay horizontally. The range control is its keyboard equivalent.
let drag;
document.addEventListener('pointerdown', event => {
  const stage = event.target.closest('.cmp[data-mode="overlay"] .cmp-v');
  if (!stage || !event.isPrimary || event.button !== 0) return;
  const control = stage.parentElement.querySelector('.position-control input');
  drag = { stage, control, x: event.clientX, start: Number(control.value), pointer: event.pointerId };
  stage.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.pointer) return;
  const offset = (event.clientX - drag.x) / drag.stage.clientWidth * 100;
  drag.control.value = String(drag.start + offset);
  drag.control.dispatchEvent(new Event('input', { bubbles: true }));
});
document.addEventListener('lostpointercapture', () => { drag = null; });

// Packs load on explicit selection. Only the latest interaction can start a cue.
const buffers = new Map();
const previousVariants = new Map();
let audioContext, activeCue, cueSequence = 0;
function stopCue() {
  cueSequence++;
  activeCue?.stop();
  activeCue = null;
}
function soundPack() {
  return document.querySelector('.demo-sound select')?.value;
}
async function playCue(eventName) {
  stopCue();
  const sequence = cueSequence;
  const pack = soundPack();
  const variants = window.speckLogDemoSounds?.[pack]?.[eventName];
  if (!audioContext || !variants?.length || document.hidden) return;
  routineSound.pause();
  try {
    await audioContext.resume();
    const buffer = await buffers.get(pack);
    if (!buffer || sequence !== cueSequence || pack !== soundPack() || document.hidden) return;
    const key = pack + '/' + eventName;
    const previous = previousVariants.get(key);
    let index = Math.floor(Math.random() * variants.length);
    if (index === previous && variants.length > 1) index = (index + 1) % variants.length;
    previousVariants.set(key, index);
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    const [start, duration] = variants[index];
    source.start(0, start, duration);
    activeCue = source;
    source.onended = () => { source.disconnect(); if (activeCue === source) activeCue = null; };
  } catch { /* A blocked or unavailable audio device leaves the demos silent. */ }
}
document.addEventListener('change', event => {
  if (event.target.matches('.demo-sound select')) {
    stopCue();
    const pack = soundPack();
    if (!pack) { routineSound.pause(); return; }
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (!buffers.has(pack)) {
        const version = pack === 'keyboard' ? '?v=2' : '';
        const decoded = fetch('demo-sounds/' + pack + '.m4a' + version).then(response => {
          if (!response.ok) throw new Error('Sound pack unavailable');
          return response.arrayBuffer();
        }).then(data => audioContext.decodeAudioData(data)).catch(() => { buffers.delete(pack); });
        buffers.set(pack, decoded);
      }
      playCue('tap');
    } catch { /* Web Audio is optional. */ }
  } else if (event.target.matches('.report-stickers input')) {
    playCue(event.target.checked ? 'toggleOn' : 'toggleOff');
  } else if (event.target.matches('.sample-treatment input, .sample-treatment select')) {
    playCue('tap');
  }
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.matches('.photo, .canvas')) playCue('mark');
  else if (button.matches('.chip')) playCue(button.getAttribute('aria-pressed') === 'true' ? 'toggleOn' : 'toggleOff');
  else if (button.matches('.save') && document.querySelector('.ci .chip[aria-pressed=true]')) playCue('success');
  else if (button.matches('.tool, [data-sev], [data-cmp], [data-view], .cal-g button, .tl-s button')) playCue('tap');
});
document.addEventListener('submit', event => {
  if (event.target.matches('.sample-treatment')) playCue('success');
});
document.addEventListener('animationstart', event => {
  if (event.animationName === 'fly' && event.target.matches('.streak .fl')) playCue('tap');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopCue(); routineSound.pause(); }
});
