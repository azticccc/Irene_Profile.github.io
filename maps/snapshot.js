const snapshotElements = {
  total: document.querySelector('#snapshot-total'),
  meta: document.querySelector('#snapshot-meta'),
  search: document.querySelector('#snapshot-search'),
  results: document.querySelector('#snapshot-results'),
  status: document.querySelector('#snapshot-status'),
  showAll: document.querySelector('#show-all'),
};

let snapshotPlaces = [];
let map;
let markers;
let allBounds;

function placePopup(place) {
  const content = document.createElement('div');
  const title = document.createElement('strong'); title.textContent = place.name;
  const address = document.createElement('p'); address.textContent = place.address || '來源沒有提供詳細地址';
  const link = document.createElement('a'); link.href = place.url; link.target = '_blank';
  link.rel = 'noopener noreferrer'; link.textContent = '在 Google Maps 查看 ↗';
  content.append(title, address, link);
  return content;
}

function showPlace(place) {
  if (!map) return;
  map.setView([place.lat, place.lng], 14);
  const marker = markers.getLayers().find(layer => layer.place === place);
  if (marker) marker.openPopup();
  document.querySelector('#snapshot-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderSnapshot() {
  const term = snapshotElements.search.value.trim().toLocaleLowerCase();
  const filtered = snapshotPlaces.filter(place =>
    `${place.name} ${place.address}`.toLocaleLowerCase().includes(term));
  snapshotElements.total.textContent = `${filtered.length} / ${snapshotPlaces.length} 筆`;
  snapshotElements.results.replaceChildren();
  if (markers) markers.clearLayers();

  if (!filtered.length) {
    const empty = document.createElement('p'); empty.className = 'empty';
    empty.textContent = '沒有符合搜尋的地點。';
    snapshotElements.results.append(empty);
  }

  for (const place of filtered) {
    const card = document.createElement('article'); card.className = 'snapshot-card'; card.setAttribute('role', 'listitem');
    const title = document.createElement('h3'); title.textContent = place.name;
    const address = document.createElement('p');
    address.textContent = place.address || '來源沒有提供詳細地址';
    if (!place.address) address.className = 'missing-address';
    const actions = document.createElement('div'); actions.className = 'snapshot-actions';
    const focus = document.createElement('button'); focus.type = 'button'; focus.className = 'quiet';
    focus.textContent = '地圖定位'; focus.addEventListener('click', () => showPlace(place));
    const link = document.createElement('a'); link.href = place.url; link.target = '_blank';
    link.rel = 'noopener noreferrer'; link.textContent = 'Google Maps ↗';
    actions.append(focus, link); card.append(title, address, actions);
    snapshotElements.results.append(card);

    if (markers) {
      const marker = L.circleMarker([place.lat, place.lng], {
        radius: 5, weight: 1, color: '#1c5e43', fillColor: '#3f9a65', fillOpacity: 0.65,
      });
      marker.place = place;
      marker.bindPopup(placePopup(place));
      markers.addLayer(marker);
    }
  }
  if (term && filtered.length && filtered.length <= 50 && map) {
    map.fitBounds(L.latLngBounds(filtered.map(place => [place.lat, place.lng])).pad(0.2), { maxZoom: 13 });
  }
}

async function loadSnapshot() {
  try {
    const response = await fetch('want-to-go.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const snapshot = await response.json();
    if (!Array.isArray(snapshot.places) || snapshot.places.length !== snapshot.total) {
      throw new Error('清單資料不完整');
    }
    snapshotPlaces = snapshot.places;
    const withAddress = snapshotPlaces.filter(place => place.address).length;
    snapshotElements.meta.textContent = `更新於 ${snapshot.updated} · ${withAddress} 筆有地址 · ${snapshot.total - withAddress} 筆來源未提供地址`;
    if (typeof L !== 'undefined') {
      allBounds = L.latLngBounds(snapshotPlaces.map(place => [place.lat, place.lng]));
      map = L.map('snapshot-map', { scrollWheelZoom: false }).setView([23.8, 121], 7);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      markers = L.layerGroup().addTo(map);
      snapshotElements.showAll.addEventListener('click', () => map.fitBounds(allBounds.pad(0.08), { maxZoom: 10 }));
    } else {
      snapshotElements.showAll.disabled = true;
      snapshotElements.status.textContent = '地圖元件目前無法載入；仍可瀏覽地點清單。';
    }
    renderSnapshot();
    snapshotElements.search.addEventListener('input', renderSnapshot);
  } catch (error) {
    snapshotElements.total.textContent = '載入失敗';
    snapshotElements.meta.textContent = '';
    snapshotElements.status.textContent = `清單暫時無法載入：${error.message}`;
  }
}

loadSnapshot();
