// Pure helpers: no DOM access, so they can be unit tested in Node.

export const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
export const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

// WMO weather interpretation codes -> label + icon.
// https://open-meteo.com/en/docs (section "WMO Weather interpretation codes")
const WMO = {
  0: ["Clear sky", "☀️", "🌙"],
  1: ["Mainly clear", "🌤️", "🌙"],
  2: ["Partly cloudy", "⛅", "☁️"],
  3: ["Overcast", "☁️", "☁️"],
  45: ["Fog", "🌫️"], 48: ["Freezing fog", "🌫️"],
  51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"],
  56: ["Freezing drizzle", "🌧️"], 57: ["Heavy freezing drizzle", "🌧️"],
  61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
  66: ["Freezing rain", "🌧️"], 67: ["Heavy freezing rain", "🌧️"],
  71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"], 77: ["Snow grains", "🌨️"],
  80: ["Light showers", "🌦️"], 81: ["Showers", "🌧️"], 82: ["Violent showers", "⛈️"],
  85: ["Snow showers", "🌨️"], 86: ["Heavy snow showers", "❄️"],
  95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm with hail", "⛈️"], 99: ["Severe thunderstorm with hail", "⛈️"],
};

export function describeWeather(code, isDay = true) {
  const entry = WMO[code];
  if (!entry) return { label: "Unknown", icon: "❔" };
  const [label, dayIcon, nightIcon] = entry;
  return { label, icon: !isDay && nightIcon ? nightIcon : dayIcon };
}

export function geocodeUrl(query, count = 5) {
  const params = new URLSearchParams({ name: query.trim(), count: String(count), language: "en", format: "json" });
  return `${GEO_URL}?${params}`;
}

export function forecastUrl(lat, lon, unit = "celsius") {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_direction_10m,precipitation",
    hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max",
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: unit === "fahrenheit" ? "fahrenheit" : "celsius",
    wind_speed_unit: unit === "fahrenheit" ? "mph" : "kmh",
  });
  return `${FORECAST_URL}?${params}`;
}

export function placeLabel(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ");
}

export function compassDirection(degrees) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

export function validateQuery(query) {
  const q = (query ?? "").trim();
  if (q.length < 2) return "Type at least 2 characters.";
  if (q.length > 80) return "That name is too long.";
  return null;
}

/** Next `hours` hourly entries starting at the current local hour. */
export function upcomingHours(hourly, currentTime, hours = 24) {
  const start = Math.max(0, hourly.time.findIndex((t) => t >= currentTime.slice(0, 13)));
  return hourly.time.slice(start, start + hours).map((time, i) => ({
    time,
    temp: Math.round(hourly.temperature_2m[start + i]),
    rain: hourly.precipitation_probability?.[start + i] ?? null,
    ...describeWeather(hourly.weather_code[start + i], hourly.is_day?.[start + i] !== 0),
  }));
}

export function dailySummary(daily) {
  return daily.time.map((date, i) => ({
    date,
    max: Math.round(daily.temperature_2m_max[i]),
    min: Math.round(daily.temperature_2m_min[i]),
    rain: daily.precipitation_probability_max?.[i] ?? null,
    ...describeWeather(daily.weather_code[i]),
  }));
}

export function dayName(isoDate, index) {
  if (index === 0) return "Today";
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
}

/** Keep the most recent unique places, newest first. */
export function addRecent(list, place, max = 5) {
  const key = (p) => `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
  return [place, ...list.filter((p) => key(p) !== key(place))].slice(0, max);
}

export const AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";

export function airQualityUrl(lat, lon) {
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: "auto",
    current: "european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone",
  });
  return `${AIR_URL}?${params}`;
}

/** European Air Quality Index bands, as defined by the European Environment Agency. */
export function aqiBand(value) {
  if (value == null || Number.isNaN(value)) return { label: "Unavailable", level: 0, advice: "" };
  const bands = [
    [20, "Good", 1, "Great air for outdoor activity."],
    [40, "Fair", 2, "Fine for almost everyone."],
    [60, "Moderate", 3, "Sensitive people may want to limit long outdoor exercise."],
    [80, "Poor", 4, "Consider reducing intense outdoor activity."],
    [100, "Very poor", 5, "Reduce outdoor activity, especially if sensitive."],
  ];
  for (const [max, label, level, advice] of bands) if (value <= max) return { label, level, advice };
  return { label: "Extremely poor", level: 6, advice: "Avoid outdoor activity where possible." };
}

/** Fraction of daylight elapsed (0 before sunrise, 1 after sunset). Times are local ISO strings. */
export function daylightProgress(sunrise, sunset, now) {
  const t = (s) => new Date(`${s}:00Z`).getTime();
  const p = (t(now.slice(0, 16)) - t(sunrise)) / (t(sunset) - t(sunrise));
  return Math.min(Math.max(p, 0), 1);
}

export function daylightLength(sunrise, sunset) {
  const mins = Math.round((new Date(`${sunset}:00Z`) - new Date(`${sunrise}:00Z`)) / 60000);
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

/** Visual theme that matches the actual conditions, so the look reflects the weather. */
export function themeFor(code, isDay) {
  if (!isDay) return "night";
  if (code >= 95) return "storm";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if (code >= 51) return "rain";
  if (code === 45 || code === 48 || code === 3) return "cloud";
  return "clear";
}
