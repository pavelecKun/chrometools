const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULTS = {
  apiKey: '',
  model: 'gemini-flash-latest',
  maxChars: 60000,
  responseLang: 'español',
  customInstructions: ''
};
const BUILTIN_MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest'];

const $ = (id) => document.getElementById(id);
const statusEl = $('status');

function setStatus(msg, kind = '') {
  statusEl.innerHTML = '';
  statusEl.className = 'status ' + kind;
  if (!msg) return;
  if (kind === 'ok' || kind === 'err') {
    const ico = document.createElement('i');
    ico.className = `fa-solid ${kind === 'ok' ? 'fa-circle-check' : 'fa-circle-xmark'}`;
    ico.setAttribute('aria-hidden', 'true');
    statusEl.appendChild(ico);
  }
  statusEl.appendChild(document.createTextNode(msg));
}

function fillModels(models, selected) {
  const sel = $('model');
  const list = Array.from(new Set([...(models || []), ...BUILTIN_MODELS, selected].filter(Boolean)));
  sel.innerHTML = '';
  for (const m of list) {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    if (m === selected) opt.selected = true;
    sel.appendChild(opt);
  }
}

async function load() {
  const s = { ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) };
  $('apiKey').value = s.apiKey;
  $('responseLang').value = s.responseLang;
  $('maxChars').value = s.maxChars;
  $('customInstructions').value = s.customInstructions;
  const { cachedModels } = await chrome.storage.local.get('cachedModels');
  fillModels(cachedModels, s.model);
}

async function listModels(apiKey) {
  const res = await fetch(`${API_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
  return (json.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => /^gemini/i.test(n) && !/(embedding|tts|image|audio|live)/i.test(n))
    .sort();
}

$('toggleKey').addEventListener('click', () => {
  const i = $('apiKey');
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  $('toggleKeyIcon').className = `fa-solid ${show ? 'fa-eye-slash' : 'fa-eye'}`;
});

$('testKey').addEventListener('click', async () => {
  const key = $('apiKey').value.trim();
  if (!key) return setStatus('Pega primero tu clave.', 'err');
  setStatus('Probando...');
  try {
    const models = await listModels(key);
    await chrome.storage.local.set({ cachedModels: models });
    fillModels(models, $('model').value);
    setStatus(`Clave válida (${models.length} modelos disponibles). No olvides Guardar.`, 'ok');
  } catch (e) {
    setStatus(e.message, 'err');
  }
});

$('loadModels').addEventListener('click', () => $('testKey').click());

$('save').addEventListener('click', async () => {
  const maxChars = Math.min(500000, Math.max(2000, Number($('maxChars').value) || DEFAULTS.maxChars));
  await chrome.storage.local.set({
    apiKey: $('apiKey').value.trim(),
    model: $('model').value || DEFAULTS.model,
    responseLang: $('responseLang').value.trim() || DEFAULTS.responseLang,
    maxChars,
    customInstructions: $('customInstructions').value.trim()
  });
  $('maxChars').value = maxChars;
  setStatus('Configuración guardada. Ya puedes usar el panel lateral (Alt+G).', 'ok');
});

load();
