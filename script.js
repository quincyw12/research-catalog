// CSV-driven catalog with dropdowns for all columns except lat/lon
// Expected headers (case sensitive):
// Faculty name, Collaborators, Institutions, Countries, latitude, longitude, research project name

const STATE = { all: [], filtered: [], map: null, markerLayer: null };
const COLS = {
  faculty: 'Faculty name',
  collab: 'Collaborators',
  inst: 'Institutions',
  country: 'Countries',
  lat: 'latitude',
  lon: 'longitude',
  project: 'research project name',
};

// --- Utilities ---
const by = s => document.querySelector(s);
const esc = s => (s ?? '').toString().trim();
const uniq = arr => [...new Set(arr.filter(v => v && v.trim() !== ''))].sort((a,b)=>a.localeCompare(b));
const alertBox = by('#alerts');

function showAlert(msg) {
  if (!alertBox) return;
  const el = document.createElement('div');
  el.className = 'alert';
  el.textContent = msg;
  alertBox.appendChild(el);
}

function tokenizeMulti(s) {
  // Split collaborators into individual names by semicolon/comma
  return esc(s).split(/[;,]/).map(t => t.trim()).filter(Boolean);
}

// Robust CSV load
async function loadCSV() {
  try {
    const res = await fetch('data/projects.csv', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const text = await res.text();
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
    if (parsed.errors?.length) showAlert('Note: Some CSV rows could not be parsed.');
    return parsed.data;
  } catch (err) {
    console.error(err);
    showAlert('Could not load data/projects.csv. Ensure the file exists and you are viewing this site via a local/remote web server (e.g., GitHub Pages).');
    return [];
  }
}

function initFilters(rows) {
  // Compute option lists
  const faculties = uniq(rows.map(r => esc(r[COLS.faculty])));
  const insts = uniq(rows.map(r => esc(r[COLS.inst])));
  const countries = uniq(rows.map(r => esc(r[COLS.country])));
  const projects = uniq(rows.map(r => esc(r[COLS.project])));
  // Collaborators: tokenize to individual names
  const collabTokens = uniq(rows.flatMap(r => tokenizeMulti(r[COLS.collab])));

  fillSelect('#filter-faculty', faculties);
  fillSelect('#filter-inst', insts);
  fillSelect('#filter-country', countries);
  fillSelect('#filter-project', projects);
  fillSelect('#filter-collab', collabTokens);
}

function fillSelect(sel, values) {
  const node = by(sel);
  for (const v of values) {
    const opt = document.createElement('option');
    opt.value = v; opt.textContent = v; node.appendChild(opt);
  }
}

function currentFilters() {
  return {
    faculty: by('#filter-faculty').value,
    collab: by('#filter-collab').value,
    inst: by('#filter-inst').value,
    country: by('#filter-country').value,
    project: by('#filter-project').value,
  };
}

function matches(r, f) {
  const collabs = tokenizeMulti(r[COLS.collab]);
  return (
    (!f.faculty || esc(r[COLS.faculty]) === f.faculty) &&
    (!f.inst || esc(r[COLS.inst]) === f.inst) &&
    (!f.country || esc(r[COLS.country]) === f.country) &&
    (!f.project || esc(r[COLS.project]) === f.project) &&
    (!f.collab || collabs.includes(f.collab))
  );
}

function render(records) {
  const wrap = by('#cards');
  wrap.innerHTML = '';
  for (const r of records) wrap.appendChild(card(r));
  updateMap(records);
  if (!records.length) showAlert('No records match your filters, or the CSV is empty.');
}

function card(r) {
  const el = document.createElement('article');
  el.className = 'card';
  const proj = esc(r[COLS.project]) || 'Untitled Project';
  const inst = esc(r[COLS.inst]) || '—';
  const cty = esc(r[COLS.country]) || '—';
  const fac = esc(r[COLS.faculty]) || '—';
  const collab = esc(r[COLS.collab]);
  el.innerHTML = `
    <h3>${proj}</h3>
    <div class="meta">${inst} • ${cty}</div>
    <div class="kv">
      <div><span class="k">Faculty:</span> ${fac}</div>
      ${collab ? `<div><span class="k">Collaborators:</span> ${collab}</div>` : ''}
    </div>
  `;
  return el;
}

function bindUI() {
  ['#filter-faculty','#filter-collab','#filter-inst','#filter-country','#filter-project'].forEach(sel => {
    by(sel).addEventListener('input', applyFilters);
    by(sel).addEventListener('change', applyFilters);
  });
  by('#btn-clear').addEventListener('click', () => {
    ['#filter-faculty','#filter-collab','#filter-inst','#filter-country','#filter-project'].forEach(sel => by(sel).value = '');
    applyFilters();
  });
}

// Map
function initMap() {
  const node = by('#map');
  if (!node) return;
  STATE.map = L.map('map', { scrollWheelZoom: true }).setView([20,0], 2);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
  }).addTo(STATE.map);
  STATE.markerLayer = L.layerGroup().addTo(STATE.map);
}

function updateMap(records) {
  if (!STATE.map) return;
  STATE.markerLayer.clearLayers();
  const pts = [];
  for (const r of records) {
    const lat = parseFloat(r[COLS.lat]); const lon = parseFloat(r[COLS.lon]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      const m = L.marker([lat, lon]);
      const title = esc(r[COLS.project]) || 'Untitled Project';
      const inst = esc(r[COLS.inst]) || '';
      m.bindPopup(`<strong>${title}</strong><br/>${inst}`);
      m.addTo(STATE.markerLayer);
      pts.push([lat, lon]);
    }
  }
  if (pts.length) STATE.map.fitBounds(L.latLngBounds(pts), { padding: [20,20] });
}

function applyFilters() {
  const f = currentFilters();
  STATE.filtered = STATE.all.filter(r => matches(r, f));
  render(STATE.filtered);
}

// Boot
(async function main(){
  initMap();
  bindUI();
  STATE.all = await loadCSV();
  if (!STATE.all.length) return;
  initFilters(STATE.all);
  STATE.filtered = STATE.all;
  render(STATE.filtered);
})();
