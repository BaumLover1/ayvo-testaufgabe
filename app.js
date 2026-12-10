// Licht-Kacheln
//
// Ablauf:
// 1. Zustand laden: zuerst aus localStorage, sonst aus lights.json.
// 2. DOM einmal aufbauen (ein Abschnitt pro Raum, eine Kachel pro Licht).
// 3. Bei jeder Änderung den Zustand anpassen, nur die betroffene Kachel
//    aktualisieren und den Zustand speichern.
//
// Das DOM wird bewusst nicht bei jeder Änderung neu gebaut: sonst würde
// der Schieberegler, den man gerade zieht, ersetzt und das Ziehen bräche ab.

const STORAGE_KEY = 'licht-kachel:v1';

const roomsEl = document.getElementById('rooms');
const statusEl = document.getElementById('status');
const summaryEl = document.getElementById('summary');
const roomTemplate = document.getElementById('room-template');
const tileTemplate = document.getElementById('tile-template');

let state = null;

// ---------- Zustand laden und speichern ----------

async function loadState() {
  const saved = readSavedState();
  if (saved) return normalize(saved);

  const response = await fetch('lights.json');
  if (!response.ok) {
    throw new Error(`lights.json konnte nicht geladen werden (HTTP ${response.status})`);
  }
  return normalize(await response.json());
}

// Sorgt dafür, dass "an" und "Helligkeit" zusammenpassen, auch wenn die
// Daten das nicht tun (z. B. "on": false mit "brightness": 80).
function normalize(data) {
  data.rooms.forEach((room) => {
    room.lights.forEach((light) => {
      light.brightness = Math.min(100, Math.max(0, Number(light.brightness) || 0));
      if (!light.on || light.brightness === 0) turnOff(light);
    });
  });
  return data;
}

function readSavedState() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return data && Array.isArray(data.rooms) ? data : null;
  } catch {
    return null; // kaputter Eintrag oder localStorage nicht verfügbar
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // z. B. privater Modus ohne Speicher: die Seite funktioniert trotzdem
  }
}

// ---------- Regeln für ein Licht ----------

// Grundregel: Ein Licht, das aus ist, hat immer Helligkeit 0.
// So passen Zustand und Regler immer zusammen ("Aus" steht nie bei 100 %).

function turnOff(light) {
  light.on = false;
  light.brightness = 0;
}

// Einschalten. Ohne Helligkeit startet das Licht bei 100 %.
function turnOn(light) {
  light.on = true;
  if (light.brightness === 0) light.brightness = 100;
}

// An/Aus umschalten
function toggleLight(light) {
  if (light.on) {
    turnOff(light);
  } else {
    turnOn(light);
  }
}

// Helligkeit setzen: 0 heißt aus, alles darüber heißt an.
function setBrightness(light, value) {
  light.brightness = value;
  light.on = value > 0;
}

// ---------- DOM aufbauen ----------

function render() {
  roomsEl.replaceChildren();

  state.rooms.forEach((room, roomIndex) => {
    const roomEl = roomTemplate.content.firstElementChild.cloneNode(true);
    const heading = roomEl.querySelector('.room-name');
    roomEl.dataset.room = roomIndex;
    heading.textContent = room.name;
    heading.id = `room-${roomIndex}`;
    roomEl.setAttribute('aria-labelledby', heading.id);
    roomEl.querySelector('.room-all-on')
      .setAttribute('aria-label', `Alle Lichter in ${room.name} einschalten`);
    roomEl.querySelector('.room-all-off')
      .setAttribute('aria-label', `Alle Lichter in ${room.name} ausschalten`);

    const tilesEl = roomEl.querySelector('.tiles');
    room.lights.forEach((light, lightIndex) => {
      tilesEl.append(createTile(light, roomIndex, lightIndex));
    });

    roomsEl.append(roomEl);
    updateRoom(roomIndex);
  });

  updateSummary();
}

function createTile(light, roomIndex, lightIndex) {
  const tile = tileTemplate.content.firstElementChild.cloneNode(true);
  tile.dataset.room = roomIndex;
  tile.dataset.light = lightIndex;

  tile.querySelector('.tile-name').textContent = light.name;

  const slider = tile.querySelector('.slider');
  slider.id = `slider-${roomIndex}-${lightIndex}`;
  slider.setAttribute('aria-label', `Helligkeit ${light.name}`);
  tile.querySelector('.tile-value').htmlFor = slider.id;

  updateTile(tile, light);
  return tile;
}

// ---------- DOM aktualisieren ----------

// animate = true: Regler und Prozentzahl gleiten zum neuen Wert
// (beim Klick auf die Kachel und bei "Alle aus"). Beim Ziehen am Regler
// ist animate = false, dann folgt die Anzeige direkt dem Finger.
function updateTile(tile, light, animate = false) {
  // --level steuert im CSS, wie stark die Kachel "leuchtet" (0 bis 1).
  // Das CSS blendet Änderungen von --level weich über (siehe @property).
  tile.classList.toggle('is-on', light.on);
  tile.style.setProperty('--level', light.brightness / 100);

  tile.querySelector('.tile-toggle').setAttribute('aria-pressed', String(light.on));
  tile.querySelector('.tile-state').textContent = light.on ? 'An' : 'Aus';

  const slider = tile.querySelector('.slider');
  slider.setAttribute('aria-valuetext', light.on ? `${light.brightness} Prozent` : 'Aus');

  if (animate && !prefersReducedMotion.matches) {
    animateSlider(tile, Number(slider.value), light.brightness);
  } else {
    stopAnimation(tile);
    showBrightness(tile, light.brightness);
  }
}

// Regler, Füllung und Prozentzahl auf einen Wert setzen
function showBrightness(tile, value) {
  const slider = tile.querySelector('.slider');
  slider.value = Math.round(value);
  slider.style.setProperty('--fill', `${value}%`);
  tile.querySelector('.tile-value').textContent = `${Math.round(value)} %`;
}

// ---------- Weiche Übergänge für den Regler ----------
// Ein <input type="range"> kann seinen Wert nicht per CSS animieren.
// Deshalb zählen wir den Wert mit requestAnimationFrame vom alten zum
// neuen Wert hoch bzw. runter (ca. 0,4 Sekunden, am Ende abgebremst).

const ANIMATION_MS = 400;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const runningAnimations = new Map(); // Kachel -> ID von requestAnimationFrame

function animateSlider(tile, from, to) {
  stopAnimation(tile);
  const startTime = performance.now();

  function step(now) {
    const progress = Math.min((now - startTime) / ANIMATION_MS, 1);
    const eased = 1 - (1 - progress) ** 3; // "ease-out": schnell starten, sanft ankommen
    showBrightness(tile, from + (to - from) * eased);

    if (progress < 1) {
      runningAnimations.set(tile, requestAnimationFrame(step));
    } else {
      runningAnimations.delete(tile);
    }
  }

  runningAnimations.set(tile, requestAnimationFrame(step));
}

function stopAnimation(tile) {
  cancelAnimationFrame(runningAnimations.get(tile));
  runningAnimations.delete(tile);
}

function updateRoom(roomIndex) {
  const room = state.rooms[roomIndex];
  const roomEl = roomsEl.querySelector(`.room[data-room="${roomIndex}"]`);
  const onCount = room.lights.filter((light) => light.on).length;

  roomEl.querySelector('.room-count').textContent = `${onCount} von ${room.lights.length} an`;
  roomEl.querySelector('.room-all-on').disabled = onCount === room.lights.length;
  roomEl.querySelector('.room-all-off').disabled = onCount === 0;
}

function updateSummary() {
  const lights = state.rooms.flatMap((room) => room.lights);
  const onCount = lights.filter((light) => light.on).length;
  summaryEl.textContent = onCount === 0
    ? 'Alle Lichter sind aus'
    : `${onCount} von ${lights.length} Lichtern an`;

  // Je mehr Licht an ist, desto wärmer der Hintergrund (0 bis 1)
  const total = lights.reduce((sum, light) => sum + light.brightness, 0);
  document.documentElement.style.setProperty('--house-level', total / (lights.length * 100));
}

// Das Licht-Objekt zu einer Kachel (über die data-Attribute)
function getLight(tile) {
  return state.rooms[Number(tile.dataset.room)].lights[Number(tile.dataset.light)];
}

// Nach jeder Änderung an einem Licht: Kachel, Raum und Kopfzeile
// aktualisieren und speichern.
function lightChanged(tile, animate = false) {
  updateTile(tile, getLight(tile), animate);
  updateRoom(Number(tile.dataset.room));
  updateSummary();
  saveState();
}

// ---------- Ereignisse ----------
// Ein Listener auf dem Container statt einem pro Kachel (Event-Delegation).

roomsEl.addEventListener('click', (event) => {
  // "Alle an" / "Alle aus" pro Raum
  const roomButton = event.target.closest('[data-action="all-on"], [data-action="all-off"]');
  if (roomButton) {
    const switchLight = roomButton.dataset.action === 'all-on' ? turnOn : turnOff;
    roomButton.closest('.room').querySelectorAll('.tile').forEach((tile) => {
      switchLight(getLight(tile));
      lightChanged(tile, true);
    });
    return;
  }

  // Ein Klick auf den Schieberegler soll nicht umschalten
  if (event.target.closest('.slider')) return;

  // Klick irgendwo auf die Kachel (oder Enter/Leertaste auf dem Button) schaltet um
  const tile = event.target.closest('.tile');
  if (!tile) return;
  toggleLight(getLight(tile));
  lightChanged(tile, true);
});

// "input" feuert schon während des Ziehens, nicht erst beim Loslassen
roomsEl.addEventListener('input', (event) => {
  if (!event.target.matches('.slider')) return;
  const tile = event.target.closest('.tile');
  setBrightness(getLight(tile), Number(event.target.value));
  lightChanged(tile);
});

document.getElementById('reset').addEventListener('click', () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignorieren, siehe saveState
  }
  start();
});

// ---------- Start ----------

async function start() {
  try {
    state = await loadState();
    render();
    statusEl.hidden = true;
  } catch (error) {
    statusEl.hidden = false;
    statusEl.classList.add('is-error');
    statusEl.textContent = location.protocol === 'file:'
      ? 'lights.json kann nicht direkt aus dem Dateisystem geladen werden. Bitte die Seite über einen lokalen Server öffnen (siehe README).'
      : `Die Lichter konnten nicht geladen werden: ${error.message}`;
  }
}

start();
