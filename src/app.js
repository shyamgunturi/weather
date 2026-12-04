import {
  addRecent, airQualityUrl, aqiBand, compassDirection, dailySummary, dayName, daylightLength, daylightProgress,
  describeWeather, forecastUrl, geocodeUrl, placeLabel, themeFor, upcomingHours, validateQuery,
} from "./weather.js";

const $ = (id) => document.getElementById(id);
const els = {
  form: $("search-form"), input: $("search-input"), suggestions: $("suggestions"),
  status: $("status"), result: $("result"), unit: $("unit-toggle"), locate: $("locate-btn"),
  recent: $("recent"), favs: $("favs"),
};

const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  },
};

let unit = store.get("unit", "celsius");
let recent = store.get("recent", []);
let favourites = store.get("favourites", []);
let currentPlace = null;
let suggestTimer = null;
let activeRequest = 0;

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

function setStatus(message, kind = "info") {
  els.status.textContent = message;
  els.status.dataset.kind = kind;
  els.status.hidden = !message;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

async function searchPlaces(query) {
  const data = await getJSON(geocodeUrl(query));
  return data.results ?? [];
}

function renderSuggestions(places) {
  els.suggestions.innerHTML = "";
  els.suggestions.hidden = places.length === 0;
  places.forEach((place, i) => {
    const li = document.createElement("li");
    li.role = "option";
    li.id = `suggestion-${i}`;
    li.tabIndex = -1;
    li.textContent = placeLabel(place);
    li.addEventListener("mousedown", (e) => { e.preventDefault(); choosePlace(place); });
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") choosePlace(place); });
    els.suggestions.append(li);
  });
}

function renderRecent() {
  els.recent.innerHTML = "";
  els.recent.hidden = recent.length === 0;
  recent.forEach((place) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = place.name;
    b.title = placeLabel(place);
    b.addEventListener("click", () => choosePlace(place));
    els.recent.append(b);
  });
}

function choosePlace(place) {
  els.input.value = placeLabel(place);
  renderSuggestions([]);
  loadForecast(place);
}

async function loadForecast(place) {
  const request = ++activeRequest;
  currentPlace = place;
  setStatus(`Loading weather for ${place.name}…`);
  els.result.setAttribute("aria-busy", "true");
  try {
    const [data, air] = await Promise.all([
      getJSON(forecastUrl(place.latitude, place.longitude, unit)),
      getJSON(airQualityUrl(place.latitude, place.longitude)).catch(() => null),
    ]);
    if (request !== activeRequest) return; // a newer search started meanwhile
    renderForecast(place, data, air);
    if (place.name !== "Your location") {
      recent = addRecent(recent, place);
      store.set("recent", recent);
      renderRecent();
    }
    setStatus("");
  } catch (err) {
    if (request === activeRequest) setStatus("Couldn't load the forecast. Check your connection and try again.", "error");
  } finally {
    els.result.removeAttribute("aria-busy");
  }
}

function tempChart(hours, unitSymbol) {
  const W = 680, H = 170, L = 24, R = 14, T = 22, B = 40;
  const temps = hours.map((h) => h.temp);
  const lo = Math.min(...temps) - 2, hi = Math.max(...temps) + 2;
  const x = (i) => L + (i / (hours.length - 1)) * (W - L - R);
  const y = (t) => T + (1 - (t - lo) / (hi - lo)) * (H - T - B);
  const line = hours.map((h, i) => `${x(i).toFixed(1)},${y(h.temp).toFixed(1)}`).join(" ");
  const barW = (W - L - R) / hours.length * 0.6;
  const bars = hours.map((h, i) => {
    const bh = ((h.rain ?? 0) / 100) * 46;
    return `<rect x="${x(i) - barW / 2}" y="${H - B - bh}" width="${barW}" height="${bh}" rx="2" class="rainbar"><title>${h.rain ?? 0}% chance of rain</title></rect>`;
  }).join("");
  const labels = hours.map((h, i) => (i % 3 === 0 ? `<text x="${x(i)}" y="${H - 22}" text-anchor="middle">${i === 0 ? "Now" : h.time.slice(11, 16)}</text>` : "")).join("");
  const temps3 = hours.map((h, i) => (i % 3 === 0 ? `<text x="${x(i)}" y="${y(h.temp) - 9}" text-anchor="middle" class="tlabel">${h.temp}°</text>` : "")).join("");
  return `<div class="tchart-wrap"><svg viewBox="0 0 ${W} ${H}" class="tchart" role="img" aria-label="Temperature and rain chance for the next 24 hours">
    <defs><linearGradient id="tg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${bars}
    <polygon points="${L},${H - B} ${line} ${W - R},${H - B}" fill="url(#tg)"/>
    <polyline points="${line}" class="tline"/>
    ${temps3}${labels}
    <text x="${L}" y="${H - 4}" class="legend">▮ chance of rain · line = temperature (${unitSymbol})</text>
  </svg></div>`;
}

function airCard(air) {
  if (!air?.current) return `<section class="card air" aria-label="Air quality"><h3>Air quality</h3><p class="muted">Not available for this location.</p></section>`;
  const c = air.current, band = aqiBand(c.european_aqi);
  const pct = Math.min((c.european_aqi ?? 0) / 120, 1) * 100;
  const fmt = (v) => (v == null ? "–" : Math.round(v));
  return `<section class="card air" aria-label="Air quality">
    <h3>Air quality <span class="muted small">European AQI</span></h3>
    <div class="aqi-row"><strong class="aqi-num aqi-${band.level}">${fmt(c.european_aqi)}</strong><div><b>${band.label}</b><p class="muted small">${band.advice}</p></div></div>
    <div class="aqi-scale"><span style="left:${pct}%"></span></div>
    <dl class="pollutants">
      <div><dt>PM2.5</dt><dd>${fmt(c.pm2_5)} <small>µg/m³</small></dd></div>
      <div><dt>PM10</dt><dd>${fmt(c.pm10)} <small>µg/m³</small></dd></div>
      <div><dt>NO₂</dt><dd>${fmt(c.nitrogen_dioxide)} <small>µg/m³</small></dd></div>
      <div><dt>O₃</dt><dd>${fmt(c.ozone)} <small>µg/m³</small></dd></div>
    </dl>
  </section>`;
}

function sunCard(today, nowIso) {
  const rise = today.sunrise[0], set = today.sunset[0];
  const p = daylightProgress(rise, set, nowIso);
  const angle = Math.PI * (1 - p);
  const sx = 100 + 80 * Math.cos(angle), sy = 95 - 80 * Math.sin(angle);
  const up = p > 0 && p < 1;
  return `<section class="card sun" aria-label="Daylight">
    <h3>Daylight <span class="muted small">${daylightLength(rise, set)} today</span></h3>
    <svg viewBox="0 0 200 110" class="sunarc" aria-hidden="true">
      <path d="M20 95 A80 80 0 0 1 180 95" class="arc"/>
      <path d="M20 95 A80 80 0 0 1 ${sx.toFixed(1)} ${sy.toFixed(1)}" class="arc done"/>
      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${up ? 8 : 6}" class="${up ? "sunball" : "moonball"}"/>
      <line x1="10" x2="190" y1="95" y2="95" class="horizon"/>
    </svg>
    <div class="sunrow"><span>🌅 ${rise.slice(11, 16)}</span><span>${up ? `${Math.round(p * 100)}% of daylight gone` : "Sun is down"}</span><span>🌇 ${set.slice(11, 16)}</span></div>
  </section>`;
}

function isFavourite(place) {
  return favourites.some((f) => f.latitude.toFixed(2) === place.latitude.toFixed(2) && f.longitude.toFixed(2) === place.longitude.toFixed(2));
}

function renderForecast(place, data, air) {
  const c = data.current;
  const units = data.current_units;
  const now = describeWeather(c.weather_code, c.is_day === 1);
  const today = data.daily;
  const hours = upcomingHours(data.hourly, c.time, 24);
  const days = dailySummary(data.daily);
  const t = (v) => `${Math.round(v)}°`;
  const time = (iso) => iso.slice(11, 16);
  const unitSymbol = unit === "celsius" ? "°C" : "°F";
  const allMin = Math.min(...days.map((d) => d.min)), allMax = Math.max(...days.map((d) => d.max));
  const fav = isFavourite(place);

  document.body.dataset.theme = themeFor(c.weather_code, c.is_day === 1);
  els.result.hidden = false;
  els.result.innerHTML = `
    <section class="card now" aria-label="Current weather">
      <div>
        <div class="place-row">
          <h2>${escapeHtml(placeLabel(place))}</h2>
          ${place.name === "Your location" ? "" : `<button type="button" class="star" id="fav-btn" aria-pressed="${fav}" title="${fav ? "Remove from" : "Add to"} favourites">${fav ? "★" : "☆"}</button>`}
        </div>
        <p class="muted">Updated ${time(c.time)} local time</p>
        <div class="now-main">
          <span class="now-icon" aria-hidden="true">${now.icon}</span>
          <span class="now-temp">${t(c.temperature_2m)}</span>
        </div>
        <p class="now-label">${now.label} · feels like ${t(c.apparent_temperature)}</p>
        <p class="muted">H ${t(today.temperature_2m_max[0])} · L ${t(today.temperature_2m_min[0])}</p>
      </div>
      <dl class="stats">
        <div><dt>Wind</dt><dd>${Math.round(c.wind_speed_10m)} ${units.wind_speed_10m} ${compassDirection(c.wind_direction_10m)}</dd></div>
        <div><dt>Humidity</dt><dd>${c.relative_humidity_2m}%</dd></div>
        <div><dt>Precipitation</dt><dd>${c.precipitation} ${units.precipitation}</dd></div>
        <div><dt>UV index (max)</dt><dd>${Math.round(today.uv_index_max[0] ?? 0)}</dd></div>
      </dl>
    </section>

    <section class="card" aria-label="Next 24 hours">
      <h3>Next 24 hours</h3>
      ${tempChart(hours, unitSymbol)}
      <ol class="hours">
        ${hours.map((h, i) => `
          <li>
            <span class="muted">${i === 0 ? "Now" : time(h.time)}</span>
            <span class="icon" aria-hidden="true">${h.icon}</span>
            <span class="sr-only">${h.label}</span>
            <strong>${h.temp}°</strong>
            ${h.rain ? `<span class="rain">${h.rain}%</span>` : `<span class="rain"></span>`}
          </li>`).join("")}
      </ol>
    </section>

    <div class="duo">${airCard(air)}${sunCard(today, c.time)}</div>

    <section class="card" aria-label="7-day forecast">
      <h3>7-day forecast</h3>
      <ol class="days">
        ${days.map((d, i) => {
          const left = ((d.min - allMin) / (allMax - allMin || 1)) * 100;
          const width = ((d.max - d.min) / (allMax - allMin || 1)) * 100;
          return `
          <li>
            <span class="day">${dayName(d.date, i)}</span>
            <span class="icon" aria-hidden="true">${d.icon}</span>
            <span class="label">${d.label}</span>
            <span class="rain">${d.rain ? `${d.rain}%` : ""}</span>
            <span class="range"><span class="muted">${d.min}°</span><span class="rbar"><i style="left:${left}%;width:${Math.max(width, 4)}%"></i></span><strong>${d.max}°</strong></span>
          </li>`;
        }).join("")}
      </ol>
    </section>`;

  $("fav-btn")?.addEventListener("click", () => {
    favourites = isFavourite(place)
      ? favourites.filter((f) => !(f.latitude.toFixed(2) === place.latitude.toFixed(2) && f.longitude.toFixed(2) === place.longitude.toFixed(2)))
      : [...favourites, place].slice(-6);
    store.set("favourites", favourites);
    renderForecast(place, data, air);
    renderFavourites();
  });
}

async function renderFavourites() {
  els.favs.hidden = favourites.length === 0;
  if (!favourites.length) return;
  els.favs.innerHTML = `<h3>Favourites</h3><div class="fav-grid">${favourites.map((f, i) => `
    <button type="button" class="fav" data-i="${i}"><span class="fav-name">${escapeHtml(f.name)}</span><span class="fav-temp" id="fav-${i}">…</span></button>`).join("")}</div>`;
  els.favs.querySelectorAll(".fav").forEach((b) => b.addEventListener("click", () => choosePlace(favourites[b.dataset.i])));
  await Promise.all(favourites.map(async (f, i) => {
    try {
      const d = await getJSON(forecastUrl(f.latitude, f.longitude, unit));
      const w = describeWeather(d.current.weather_code, d.current.is_day === 1);
      $(`fav-${i}`).textContent = `${w.icon} ${Math.round(d.current.temperature_2m)}°`;
    } catch { $(`fav-${i}`).textContent = "–"; }
  }));
}

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const error = validateQuery(els.input.value);
  if (error) return setStatus(error, "error");
  setStatus("Searching…");
  try {
    const places = await searchPlaces(els.input.value);
    if (!places.length) return setStatus(`No places found for "${els.input.value.trim()}".`, "error");
    choosePlace(places[0]);
  } catch {
    setStatus("Search failed. Check your connection and try again.", "error");
  }
});

els.input.addEventListener("input", () => {
  clearTimeout(suggestTimer);
  if (validateQuery(els.input.value)) return renderSuggestions([]);
  suggestTimer = setTimeout(async () => {
    try { renderSuggestions(await searchPlaces(els.input.value)); } catch { renderSuggestions([]); }
  }, 300);
});

els.input.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" && !els.suggestions.hidden) {
    e.preventDefault();
    els.suggestions.firstElementChild?.focus();
  }
  if (e.key === "Escape") renderSuggestions([]);
});

els.suggestions.addEventListener("keydown", (e) => {
  const item = document.activeElement;
  if (e.key === "ArrowDown") { e.preventDefault(); item.nextElementSibling?.focus(); }
  if (e.key === "ArrowUp") { e.preventDefault(); (item.previousElementSibling ?? els.input).focus(); }
  if (e.key === "Escape") { renderSuggestions([]); els.input.focus(); }
});

els.input.addEventListener("blur", () => setTimeout(() => {
  if (!els.suggestions.contains(document.activeElement)) renderSuggestions([]);
}, 100));

els.unit.addEventListener("click", () => {
  unit = unit === "celsius" ? "fahrenheit" : "celsius";
  store.set("unit", unit);
  updateUnitButton();
  if (currentPlace) loadForecast(currentPlace);
  renderFavourites();
});

function updateUnitButton() {
  els.unit.textContent = unit === "celsius" ? "°C" : "°F";
  els.unit.setAttribute("aria-label", `Units: ${unit}. Switch to ${unit === "celsius" ? "Fahrenheit" : "Celsius"}`);
}

els.locate.addEventListener("click", () => {
  if (!navigator.geolocation) return setStatus("Your browser doesn't support location.", "error");
  setStatus("Finding your location…");
  navigator.geolocation.getCurrentPosition(
    (pos) => loadForecast({ name: "Your location", latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
    () => setStatus("Location permission was denied. Search for a city instead.", "error"),
    { timeout: 10000 },
  );
});

updateUnitButton();
renderRecent();
renderFavourites();
loadForecast(recent[0] ?? { name: "London", admin1: "England", country: "United Kingdom", latitude: 51.50853, longitude: -0.12574 });
