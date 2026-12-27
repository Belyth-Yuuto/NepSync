const list = document.querySelector('#item-list');
const form = document.querySelector('#add-form');
const input = document.querySelector('#item-input');
const picker = document.querySelector('#media-picker');
const player = document.querySelector('#player');
const dropZone = document.querySelector('#drop-zone');
const statusEl = document.querySelector('#status');

let currentUrl = null;

function setStatus(message) {
  if (statusEl) statusEl.textContent = message;
}

function revokeCurrentUrl() {
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

function isSupportedMedia(file) {
  if (file.type) {
    return file.type.startsWith('video/') || file.type.startsWith('audio/');
  }
  return /\.(mp4|webm|ogg|mov|m4v|mp3|wav)$/i.test(file.name);
}

async function setPlayerSource(src, label, { isObjectUrl = false } = {}) {
  if (!player) return;

  if (!isObjectUrl) revokeCurrentUrl();
  player.src = src;
  player.hidden = false;
  player.load();

  try {
    await player.play();
    setStatus(`Playing: ${label}`);
  } catch (err) {
    if (err.name === 'AbortError') return; // Se cargó otro medio encima
    if (err.name === 'NotAllowedError') {
      setStatus(`Loaded: ${label} (press play to start)`);
    } else {
      setStatus(`Could not play ${label}: ${err.message}`);
    }
  }
}

async function loadMediaFile(file) {
  if (!file || !player) return;

  if (!isSupportedMedia(file)) {
    setStatus(`Unsupported file type: ${file.name}`);
    return;
  }

  revokeCurrentUrl();
  currentUrl = URL.createObjectURL(file);
  await setPlayerSource(currentUrl, file.name, { isObjectUrl: true });
}

if (player) {
  player.addEventListener('error', () => {
    const code = player.error?.code;
    setStatus(
      code
        ? `Could not decode this file (error code ${code}). Try MP4 (H.264/AAC) or WebM.`
        : 'Could not load media file.',
    );
  });
}

if (picker) {
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    if (!file) return;
    loadMediaFile(file);
  });
}

if (dropZone) {
  let dragDepth = 0;

  // Evita que el navegador abra el vídeo en la pestaña si se suelta fuera de la zona
  ['dragover', 'drop'].forEach((eventName) => {
    window.addEventListener(eventName, (event) => event.preventDefault());
  });

  dropZone.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dragDepth += 1;
    dropZone.classList.add('is-dragover');
  });

  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });

  dropZone.addEventListener('dragleave', (event) => {
    event.preventDefault();
    dragDepth -= 1;
    if (dragDepth <= 0) {
      dragDepth = 0;
      dropZone.classList.remove('is-dragover');
    }
  });

  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropZone.classList.remove('is-dragover');

    const file = event.dataTransfer?.files?.[0];
    if (!file) return;

    if (picker) picker.value = '';
    loadMediaFile(file);
  });
}

window.addEventListener('beforeunload', revokeCurrentUrl);

function render(items = []) {
  if (!list) return;
  list.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement('li');
      li.textContent = item;
      return li;
    }),
  );
}

if (form && input) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;

    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      render(data.items);
      input.value = '';
    } catch (err) {
      setStatus(`Could not add item: ${err.message}`);
    }
  });
}

async function init() {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const initial = await res.json();
    render(initial.items);
  } catch (err) {
    setStatus(`Could not load initial items: ${err.message}`);
  }
}

init();