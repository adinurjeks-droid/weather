// ===== Настройки API (все бесплатные, ключ не нужен) =====
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';   // поиск города -> координаты
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';       // погода по координатам
const WIKI_URL = 'https://ru.wikipedia.org/api/rest_v1/page/summary/'; // фото города

const $ = s => document.querySelector(s);
const HISTORY_KEY = 'weatherHistory';

// ===== Коды погоды Open-Meteo -> текст, иконка, тип =====
function describe(code) {
  if (code === 0) return ['Ясно', '☀️', 'clear'];
  if (code <= 2) return ['Малооблачно', '🌤️', 'clouds'];
  if (code === 3) return ['Пасмурно', '☁️', 'clouds'];
  if (code === 45 || code === 48) return ['Туман', '🌫️', 'fog'];
  if (code <= 57) return ['Морось', '🌦️', 'rain'];
  if (code <= 67) return ['Дождь', '🌧️', 'rain'];
  if (code <= 77) return ['Снег', '❄️', 'snow'];
  if (code <= 82) return ['Ливень', '🌧️', 'rain'];
  if (code <= 86) return ['Снегопад', '🌨️', 'snow'];
  return ['Гроза', '⛈️', 'storm'];
}

// ===== Запросы к API =====
async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Ошибка сети');
  return res.json();
}

async function findCity(query) {
  const data = await getJson(`${GEO_URL}?name=${encodeURIComponent(query)}&count=1&language=ru`);
  if (!data.results || !data.results.length) throw new Error(`Город «${query}» не найден. Проверьте название.`);
  return data.results[0];
}

async function getWeather(lat, lon) {
  const p = `latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto';
  return getJson(`${WEATHER_URL}?${p}`);
}

async function getCityPhoto(name) {
  try {
    const d = await getJson(WIKI_URL + encodeURIComponent(name));
    return (d.thumbnail && d.thumbnail.source) || null;
  } catch { return null; }
}

// ===== Советы по погоде и времени года =====
function getSeason(lat) {
  const m = new Date().getMonth(); // 0..11
  let s = (m === 11 || m <= 1) ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  if (lat < 0) s = { winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' }[s]; // южное полушарие
  return s;
}

function buildAdvice(temp, wind, type, season) {
  const a = [];
  if (type === 'rain') a.push('☂️ На улице дождь — возьмите зонт и обувь, которая не промокает.');
  if (type === 'snow') a.push('⛄ Идёт снег — наденьте тёплую обувь с нескользкой подошвой.');
  if (type === 'storm') a.push('⚡ Гроза — лучше не выходить без необходимости и держаться подальше от деревьев.');
  if (type === 'fog') a.push('🌫️ Туман — на дороге будьте внимательны, видимость плохая.');

  if (temp <= -15) a.push('🧣 Очень холодно: пуховик, шапка, шарф, перчатки и тёплое бельё.');
  else if (temp <= 0) a.push('🧥 Мороз: тёплая куртка, шапка и перчатки.');
  else if (temp <= 10) a.push('🧥 Прохладно: куртка и свитер.');
  else if (temp <= 18) a.push('🧶 Свежо: лёгкая куртка или худи.');
  else if (temp <= 25) a.push('👕 Тепло: подойдут футболка и лёгкие брюки.');
  else {
    a.push('🩳 Жарко: лёгкая одежда, головной убор и бутылка воды.');
    if (temp >= 32) a.push('🥵 Очень жарко — избегайте солнца в полдень и пейте больше воды.');
  }
  if (wind >= 30) a.push('💨 Сильный ветер — лучше надеть что-то ветрозащитное.');

  const tips = {
    winter: '❄️ Зима: берегите лицо и руки от обморожения, одевайтесь «в несколько слоёв».',
    spring: '🌷 Весна: погода переменчивая, на всякий случай возьмите зонт.',
    summer: '🕶️ Лето: используйте солнцезащитный крем и очки, не забывайте про воду.',
    autumn: '🍂 Осень: одевайтесь слоями, а зонт лучше держать в сумке.'
  };
  a.push(tips[season]);
  return a;
}

// ===== История поиска =====
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch { return []; }
}
function saveHistory(name) {
  let h = loadHistory().filter(x => x.toLowerCase() !== name.toLowerCase());
  h.unshift(name);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 8)));
  renderHistory();
}
function renderHistory() {
  const box = $('#history');
  const h = loadHistory();
  box.innerHTML = '';
  if (!h.length) { box.innerHTML = '<span class="empty">Пока пусто — найдите первый город</span>'; return; }
  h.forEach(name => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = name;
    b.onclick = () => { $('#cityInput').value = name; showCity(name); };
    box.appendChild(b);
  });
}

// ===== Показ погоды =====
async function showCity(query) {
  const err = $('#error');
  err.hidden = true;
  try {
    const city = await findCity(query);
    const w = await getWeather(city.latitude, city.longitude);
    const [desc, icon, type] = describe(w.current.weather_code);
    const temp = Math.round(w.current.temperature_2m);

    $('#cityName').textContent = `${city.name}${city.country ? ', ' + city.country : ''}`;
    $('#temp').textContent = `${temp}°C`;
    $('#icon').textContent = icon;
    $('#desc').textContent = desc;
    $('#feels').textContent = `${Math.round(w.current.apparent_temperature)}°C`;
    $('#hum').textContent = `${w.current.relative_humidity_2m}%`;
    $('#wind').textContent = `${Math.round(w.current.wind_speed_10m)} км/ч`;

    $('#advice').innerHTML = buildAdvice(temp, w.current.wind_speed_10m, type, getSeason(city.latitude))
      .map(t => `<li>${t}</li>`).join('');

    $('#forecast').innerHTML = w.daily.time.map((d, i) => {
      const day = new Date(d).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
      return `<div class="day"><small>${day}</small><div class="em">${describe(w.daily.weather_code[i])[1]}</div>
        <b>${Math.round(w.daily.temperature_2m_max[i])}°</b> <small>${Math.round(w.daily.temperature_2m_min[i])}°</small></div>`;
    }).join('');

    const img = $('#cityPhoto');
    img.hidden = true;
    $('#result').hidden = false;
    saveHistory(city.name);
    const photo = await getCityPhoto(city.name);
    if (photo) { img.src = photo; img.alt = `Фото: ${city.name}`; img.hidden = false; }
  } catch (e) {
    err.textContent = e.message === 'Ошибка сети' ? 'Не удалось получить данные. Проверьте интернет.' : e.message;
    err.hidden = false;
  }
}

// ===== Сравнение городов =====
async function compareCities(a, b) {
  const err = $('#compareError');
  err.hidden = true;
  try {
    const [ca, cb] = await Promise.all([findCity(a), findCity(b)]);
    const [wa, wb] = await Promise.all([getWeather(ca.latitude, ca.longitude), getWeather(cb.latitude, cb.longitude)]);
    const ta = Math.round(wa.current.temperature_2m), tb = Math.round(wb.current.temperature_2m);
    const diff = Math.abs(ta - tb);
    const cls = (x, y) => x > y ? 'warm' : x < y ? 'cold' : '';
    const card = (c, w, t, k) => `<div class="cc ${k}"><b>${c.name}</b><div class="t">${t}°C</div>
      <div>${describe(w.current.weather_code)[1]} ${describe(w.current.weather_code)[0]}</div>
      <small>Ветер ${Math.round(w.current.wind_speed_10m)} км/ч · влажность ${w.current.relative_humidity_2m}%</small></div>`;
    $('#compareCards').innerHTML = card(ca, wa, ta, cls(ta, tb)) + card(cb, wb, tb, cls(tb, ta));
    $('#compareText').textContent = diff === 0
      ? `В ${ca.name} и ${cb.name} сейчас одинаковая температура: ${ta}°C.`
      : `Сейчас в ${ta > tb ? ca.name : cb.name} теплее, а в ${ta > tb ? cb.name : ca.name} холоднее — разница ${diff}°C.`;
    $('#compareResult').hidden = false;
  } catch (e) {
    $('#compareResult').hidden = true;
    err.textContent = e.message === 'Ошибка сети' ? 'Не удалось получить данные. Проверьте интернет.' : e.message;
    err.hidden = false;
  }
}

// ===== События =====
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); showCity($('#cityInput').value.trim()); });
$('#compareForm').addEventListener('submit', e => { e.preventDefault(); compareCities($('#cityA').value.trim(), $('#cityB').value.trim()); });
$('#clearHistory').addEventListener('click', () => { localStorage.removeItem(HISTORY_KEY); renderHistory(); });
renderHistory();
