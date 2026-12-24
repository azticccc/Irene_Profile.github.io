const snapshotElements = {
  total: document.querySelector('#snapshot-total'),
  meta: document.querySelector('#snapshot-meta'),
  search: document.querySelector('#snapshot-search'),
  searchLabel: document.querySelector('.snapshot > .search-label'),
  sort: document.querySelector('.snapshot-sort'),
  results: document.querySelector('#snapshot-results'),
  status: document.querySelector('#snapshot-status'),
  showAll: document.querySelector('#show-all'),
  expandMap: document.querySelector('#expand-map'),
  mapDrawer: document.querySelector('#map-drawer'),
  mapDrawerBody: document.querySelector('#map-drawer-body'),
  mapListToggle: document.querySelector('#map-list-toggle'),
  nearby: document.querySelector('#nearby-sort'),
  original: document.querySelector('#original-sort'),
};

let snapshotPlaces = [];
let map;
let markers;
let allBounds;
let userLocation = null;

function toggleMapList(force) {
  const open = force ?? !snapshotElements.mapDrawer.classList.contains('is-open');
  snapshotElements.mapDrawer.classList.toggle('is-open', open);
  snapshotElements.mapListToggle.textContent = open ? '收起地點清單' : '顯示地點清單';
  snapshotElements.mapListToggle.setAttribute('aria-expanded', String(open));
  if (map) requestAnimationFrame(() => map.invalidateSize());
}

function toggleMapExpansion(force) {
  const mapArea = document.querySelector('.map-area');
  const expanded = force ?? !mapArea.classList.contains('is-expanded');
  if (expanded) {
    snapshotElements.mapDrawerBody.append(
      snapshotElements.searchLabel,
      snapshotElements.search,
      snapshotElements.sort,
      snapshotElements.status,
      snapshotElements.results,
    );
  } else {
    toggleMapList(false);
    const layout = document.querySelector('.snapshot-layout');
    document.querySelector('.snapshot-head').after(
      snapshotElements.searchLabel,
      snapshotElements.search,
      snapshotElements.sort,
    );
    layout.insertBefore(snapshotElements.results, mapArea);
    layout.after(snapshotElements.status);
  }
  mapArea.classList.toggle('is-expanded', expanded);
  document.body.classList.toggle('map-expanded', expanded);
  snapshotElements.mapDrawer.hidden = !expanded;
  snapshotElements.expandMap.textContent = expanded ? '關閉放大地圖' : '放大地圖';
  snapshotElements.expandMap.setAttribute('aria-pressed', String(expanded));
  if (map) requestAnimationFrame(() => map.invalidateSize());
}

function distanceKm(lat1, lng1, lat2, lng2) {
  const toRadians = degrees => degrees * Math.PI / 180;
  const deltaLat = toRadians(lat2 - lat1);
  const deltaLng = toRadians(lng2 - lng1);
  const arc = Math.sin(deltaLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(deltaLng / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(arc), Math.sqrt(1 - arc));
}

function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 10) * 100} 公尺`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} 公里`;
}

function sortByCurrentLocation() {
  if (!navigator.geolocation) {
    snapshotElements.status.textContent = '此瀏覽器不支援位置功能。';
    return;
  }
  snapshotElements.nearby.disabled = true;
  snapshotElements.nearby.textContent = '定位中…';
  snapshotElements.status.textContent = '正在取得目前位置…';
  navigator.geolocation.getCurrentPosition(position => {
    const { latitude, longitude, accuracy } = position.coords;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      snapshotElements.status.textContent = '取得的位置資料無效，請再試一次。';
      snapshotElements.nearby.disabled = false;
      snapshotElements.nearby.textContent = userLocation ? '更新目前位置' : '依目前位置排序';
      return;
    }
    userLocation = { lat: latitude, lng: longitude };
    snapshotElements.nearby.disabled = false;
    snapshotElements.nearby.textContent = '更新目前位置';
    snapshotElements.original.hidden = false;
    snapshotElements.nearby.setAttribute('aria-pressed', 'true');
    renderSnapshot();
    snapshotElements.results.scrollTop = 0;
    snapshotElements.status.textContent = `已依直線距離排序。定位精度約 ${formatDistance(accuracy / 1000)}；位置只用於這個頁面的計算。`;
  }, error => {
    snapshotElements.nearby.disabled = false;
    snapshotElements.nearby.textContent = userLocation ? '更新目前位置' : '依目前位置排序';
    const messages = {
      1: '位置權限未允許。請在瀏覽器允許此網站使用位置後再試。',
      2: '目前無法取得位置，請確認裝置定位已開啟。',
      3: '取得位置逾時，請再試一次。',
    };
    snapshotElements.status.textContent = messages[error.code] || '無法取得位置，請再試一次。';
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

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
  if (document.body.classList.contains('map-expanded')) toggleMapList(false);
  map.setView([place.lat, place.lng], 14);
  const marker = markers.getLayers().find(layer => layer.place === place);
  if (marker) marker.openPopup();
  if (!document.body.classList.contains('map-expanded')) {
    document.querySelector('#snapshot-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function renderSnapshot() {
  const term = snapshotElements.search.value.trim().toLocaleLowerCase();
  const filtered = snapshotPlaces.filter(place =>
    `${place.name} ${place.address}`.toLocaleLowerCase().includes(term));
  const ordered = filtered.map(place => ({
    place,
    distance: userLocation ? distanceKm(userLocation.lat, userLocation.lng, place.lat, place.lng) : null,
  }));
  if (userLocation) ordered.sort((a, b) => a.distance - b.distance);
  snapshotElements.total.textContent = `${filtered.length} / ${snapshotPlaces.length} 筆`;
  snapshotElements.results.replaceChildren();
  if (markers) markers.clearLayers();

  if (!filtered.length) {
    const empty = document.createElement('p'); empty.className = 'empty';
    empty.textContent = '沒有符合搜尋的地點。';
    snapshotElements.results.append(empty);
  }

  for (const { place, distance } of ordered) {
    const card = document.createElement('article'); card.className = 'snapshot-card'; card.setAttribute('role', 'listitem');
    const title = document.createElement('h3'); title.textContent = place.name;
    const address = document.createElement('p');
    address.textContent = place.address || '來源沒有提供詳細地址';
    if (!place.address) address.className = 'missing-address';
    const distanceLabel = document.createElement('p'); distanceLabel.className = 'distance';
    if (distance !== null) distanceLabel.textContent = `距離約 ${formatDistance(distance)}`;
    const actions = document.createElement('div'); actions.className = 'snapshot-actions';
    const focus = document.createElement('button'); focus.type = 'button'; focus.className = 'quiet';
    focus.textContent = '地圖定位'; focus.addEventListener('click', () => showPlace(place));
    const link = document.createElement('a'); link.href = place.url; link.target = '_blank';
    link.rel = 'noopener noreferrer'; link.textContent = 'Google Maps ↗';
    actions.append(focus, link); card.append(title, address);
    if (distance !== null) card.append(distanceLabel);
    card.append(actions);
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
    snapshotElements.expandMap.addEventListener('click', () => toggleMapExpansion());
    snapshotElements.mapListToggle.addEventListener('click', () => toggleMapList());
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && document.body.classList.contains('map-expanded')) toggleMapExpansion(false);
    });
    snapshotElements.nearby.disabled = false;
    snapshotElements.nearby.addEventListener('click', sortByCurrentLocation);
    snapshotElements.original.addEventListener('click', () => {
      userLocation = null;
      snapshotElements.original.hidden = true;
      snapshotElements.nearby.textContent = '依目前位置排序';
      snapshotElements.nearby.setAttribute('aria-pressed', 'false');
      renderSnapshot();
      snapshotElements.results.scrollTop = 0;
      snapshotElements.status.textContent = '已恢復清單原順序。';
    });
  } catch (error) {
    snapshotElements.total.textContent = '載入失敗';
    snapshotElements.meta.textContent = '';
    snapshotElements.status.textContent = `清單暫時無法載入：${error.message}`;
  }
}

loadSnapshot();
