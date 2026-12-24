const storageKey = 'personal-map-places-v1';
const sharedStorageKey = 'personal-map-shared-lists-v1';
const form = document.querySelector('#place-form');
const container = document.querySelector('#places');
const search = document.querySelector('#search');
const message = document.querySelector('#message');
let places = load();
let sharedLists = loadSharedLists();

function loadSharedLists() {
  try {
    const value = JSON.parse(localStorage.getItem(sharedStorageKey) || '[]');
    return Array.isArray(value) ? value.filter(item => item && typeof item.url === 'string' && isMapsUrl(item.url)) : [];
  } catch { return []; }
}

function saveSharedLists() { localStorage.setItem(sharedStorageKey, JSON.stringify(sharedLists)); }

function renderSharedLists() {
  const container = document.querySelector('#shared-lists');
  document.querySelector('#shared-count').textContent = String(sharedLists.length);
  container.replaceChildren();
  if (!sharedLists.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '還沒有共享清單。貼上一條 Google Maps 共享清單連結即可加入。';
    container.append(empty);
    return;
  }
  for (const [index, item] of sharedLists.entries()) {
    const card = document.createElement('article'); card.className = 'place';
    const info = document.createElement('div');
    const title = document.createElement('h3');
    const link = document.createElement('a');
    link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = `收藏清單 ${sharedLists.length - index} ↗`;
    title.append(link); info.append(title);
    const url = document.createElement('p'); url.className = 'saved-url'; url.textContent = item.url;
    info.append(url);
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'delete'; remove.textContent = '刪除';
    remove.setAttribute('aria-label', `刪除收藏清單 ${sharedLists.length - index}`);
    remove.addEventListener('click', () => { sharedLists = sharedLists.filter(list => list.url !== item.url); saveSharedLists(); renderSharedLists(); });
    card.append(info, remove); container.append(card);
  }
}

document.querySelector('#shared-form').addEventListener('submit', event => {
  event.preventDefault();
  const input = document.querySelector('#shared-url');
  const status = document.querySelector('#shared-message');
  const url = input.value.trim();
  if (!isMapsUrl(url)) { status.textContent = '請貼上 Google Maps 的共享清單連結。'; return; }
  if (sharedLists.some(item => item.url === url)) { status.textContent = '這條連結已經加入。'; return; }
  sharedLists.unshift({ url });
  saveSharedLists(); renderSharedLists();
  input.value = '';
  status.textContent = '已加入清單。點選下方連結即可在 Google Maps 瀏覽。';
});

renderSharedLists();

function load() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(value) ? value.filter(p => p && typeof p.url === 'string') : [];
  } catch { return []; }
}

function save() { localStorage.setItem(storageKey, JSON.stringify(places)); }

function isMapsUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && (
      host === 'maps.app.goo.gl' || host === 'goo.gl' && url.pathname.startsWith('/maps/') ||
      (host === 'google.com' || host === 'www.google.com' || host === 'maps.google.com') &&
      (url.pathname.startsWith('/maps') || host === 'maps.google.com')
    );
  } catch { return false; }
}

function addPlace(place) {
  if (!isMapsUrl(place.url)) return false;
  if (places.some(p => p.url === place.url)) return false;
  places.unshift({ id: crypto.randomUUID(), name: place.name || '未命名地點', url: place.url,
    category: place.category || '', note: place.note || '' });
  return true;
}

function render() {
  const term = search.value.trim().toLocaleLowerCase();
  const filtered = places.filter(p => [p.name, p.category, p.note].some(v => String(v || '').toLocaleLowerCase().includes(term)));
  document.querySelector('#count').textContent = String(places.length);
  container.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = places.length ? '沒有符合搜尋的地點。' : '還沒有地點。可以貼上連結，或匯入 Google Takeout 的 CSV。';
    container.append(empty);
    return;
  }
  for (const place of filtered) {
    const card = document.createElement('article'); card.className = 'place';
    const info = document.createElement('div');
    const title = document.createElement('h3');
    const link = document.createElement('a'); link.href = place.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = place.name;
    title.append(link); info.append(title);
    if (place.category) { const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = place.category; info.append(tag); }
    if (place.note) { const note = document.createElement('p'); note.textContent = place.note; info.append(note); }
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'delete'; remove.textContent = '刪除';
    remove.addEventListener('click', () => { places = places.filter(p => p.id !== place.id); save(); render(); });
    card.append(info, remove); container.append(card);
  }
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); if (row.some(v => v.trim())) rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); if (row.some(v => v.trim())) rows.push(row);
  return rows;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(form);
  const place = Object.fromEntries(data.entries());
  if (!isMapsUrl(place.url)) { message.textContent = '請輸入 Google Maps 的地點連結。'; return; }
  if (!addPlace(place)) { message.textContent = '這個連結已經收藏。'; return; }
  save(); render(); form.reset(); message.textContent = '已加入收藏。';
});

document.querySelector('#csv-input').addEventListener('change', async event => {
  let added = 0, skipped = 0;
  for (const file of event.target.files) {
    const rows = parseCsv(await file.text());
    if (!rows.length) continue;
    const headers = rows.shift().map(v => v.trim().toLowerCase());
    const column = (...names) => headers.findIndex(h => names.includes(h));
    const urlIndex = column('url', 'link', 'maps url', 'google maps url', '連結', '網址');
    const nameIndex = column('title', 'name', 'place', '名稱', '地點');
    const noteIndex = column('note', 'notes', 'comment', '備註');
    for (const row of rows) {
      const url = urlIndex >= 0 ? row[urlIndex] : row.find(v => isMapsUrl(v));
      if (url && addPlace({ url: url.trim(), name: nameIndex >= 0 ? row[nameIndex] : '',
        note: noteIndex >= 0 ? row[noteIndex] : '', category: file.name.replace(/\.csv$/i, '') })) added++;
      else skipped++;
    }
  }
  save(); render(); message.textContent = `匯入 ${added} 筆；略過 ${skipped} 筆無效或重複資料。`;
  event.target.value = '';
});

document.querySelector('#export-button').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(places, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'map-places-backup.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

search.addEventListener('input', render);
render();
