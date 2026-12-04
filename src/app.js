import {
  addRecent, compassDirection, dailySummary, dayName, describeWeather,
  forecastUrl, geocodeUrl, placeLabel, upcomingHours, validateQuery,
} from "./weather.js";

const $ = (id) => document.getElementById(id);
const els = {
  form: $("search-form"), input: $("search-input"), suggestions: $("suggestions"),
  status: $("status"), result: $("result"), unit: $("unit-toggle"), locate: $("locate-btn"),
  recent: $("recent"),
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
    const data = await getJSON(forecastUrl(place.latitude, place.longitude, unit));
    if (request !== activeRequest) return; // a newer search started meanwhile
    renderForecast(place, data);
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

function renderForecast(place, data) {
  const c = data.current;
  const units = data.current_units;
  const now = describeWeather(c.weather_code, c.is_day === 1);
  const today = data.daily;
  const hours = upcomingHours(data.hourly, c.time, 24);
  const days = dailySummary(data.daily);
  const t = (v) => `${Math.round(v)}°`;
  const time = (iso) => iso.slice(11, 16);

  document.body.dataset.theme = c.is_day === 1 ? "day" : "night";
  els.result.hidden = false;
  els.result.innerHTML = `
    <section class="card now" aria-label="Current weather">
      <div>
        <h2>${escapeHtml(placeLabel(place))}</h2>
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
        <div><dt>UV index</dt><dd>${Math.round(today.uv_index_max[0] ?? 0)}</dd></div>
        <div><dt>Sunrise</dt><dd>${time(today.sunrise[0])}</dd></div>
        <div><dt>Sunset</dt><dd>${time(today.sunset[0])}</dd></div>
      </dl>
    </section>

    <section class="card" aria-label="Next 24 hours">
      <h3>Next 24 hours</h3>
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

    <section class="card" aria-label="7-day forecast">
      <h3>7-day forecast</h3>
      <ol class="days">
        ${days.map((d, i) => `
          <li>
            <span class="day">${dayName(d.date, i)}</span>
            <span class="icon" aria-hidden="true">${d.icon}</span>
            <span class="label">${d.label}</span>
            <span class="rain">${d.rain ? `${d.rain}%` : ""}</span>
            <span class="range"><span class="muted">${d.min}°</span> <strong>${d.max}°</strong></span>
          </li>`).join("")}
      </ol>
    </section>`;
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
loadForecast(recent[0] ?? { name: "London", admin1: "England", country: "United Kingdom", latitude: 51.50853, longitude: -0.12574 });
