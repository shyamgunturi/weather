import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addRecent, compassDirection, dailySummary, dayName, describeWeather,
  forecastUrl, geocodeUrl, placeLabel, upcomingHours, validateQuery,
} from "../src/weather.js";

test("describeWeather maps WMO codes and picks night icons", () => {
  assert.deepEqual(describeWeather(0, true), { label: "Clear sky", icon: "☀️" });
  assert.equal(describeWeather(0, false).icon, "🌙");
  assert.equal(describeWeather(63).label, "Rain");
  assert.equal(describeWeather(95).label, "Thunderstorm");
  assert.equal(describeWeather(1234).label, "Unknown");
});

test("geocodeUrl trims and encodes the query", () => {
  const url = new URL(geocodeUrl("  São Paulo "));
  assert.equal(url.searchParams.get("name"), "São Paulo");
  assert.equal(url.searchParams.get("count"), "5");
});

test("forecastUrl switches temperature and wind units", () => {
  const c = new URL(forecastUrl(54.57, -1.23));
  assert.equal(c.searchParams.get("temperature_unit"), "celsius");
  assert.equal(c.searchParams.get("wind_speed_unit"), "kmh");
  const f = new URL(forecastUrl(54.57, -1.23, "fahrenheit"));
  assert.equal(f.searchParams.get("temperature_unit"), "fahrenheit");
  assert.equal(f.searchParams.get("wind_speed_unit"), "mph");
  assert.equal(f.searchParams.get("timezone"), "auto");
});

test("placeLabel joins parts and drops duplicates", () => {
  assert.equal(placeLabel({ name: "Middlesbrough", admin1: "England", country: "United Kingdom" }),
    "Middlesbrough, England, United Kingdom");
  assert.equal(placeLabel({ name: "Singapore", admin1: "Singapore", country: "Singapore" }), "Singapore");
});

test("compassDirection rounds to 8 points and handles wrap-around", () => {
  assert.equal(compassDirection(0), "N");
  assert.equal(compassDirection(44), "NE");
  assert.equal(compassDirection(200), "S");
  assert.equal(compassDirection(359), "N");
  assert.equal(compassDirection(-90), "W");
});

test("validateQuery rejects empty, short and long input", () => {
  assert.ok(validateQuery(""));
  assert.ok(validateQuery(" a "));
  assert.ok(validateQuery("x".repeat(81)));
  assert.equal(validateQuery("Leeds"), null);
});

test("upcomingHours starts at the current hour", () => {
  const hourly = {
    time: ["2026-12-04T06:00", "2026-12-04T07:00", "2026-12-04T08:00", "2026-12-04T09:00"],
    temperature_2m: [3.2, 4.6, 5.4, 6.1],
    weather_code: [3, 61, 61, 2],
    precipitation_probability: [10, 60, 70, 20],
    is_day: [0, 0, 1, 1],
  };
  const hours = upcomingHours(hourly, "2026-12-04T07:45", 2);
  assert.equal(hours.length, 2);
  assert.equal(hours[0].time, "2026-12-04T07:00");
  assert.equal(hours[0].temp, 5);
  assert.equal(hours[0].label, "Light rain");
  assert.equal(hours[1].rain, 70);
});

test("dailySummary rounds temperatures", () => {
  const days = dailySummary({
    time: ["2026-12-04"], temperature_2m_max: [8.6], temperature_2m_min: [1.4],
    weather_code: [80], precipitation_probability_max: [55],
  });
  assert.deepEqual(days[0], { date: "2026-12-04", max: 9, min: 1, rain: 55, label: "Light showers", icon: "🌦️" });
});

test("dayName labels today and weekdays", () => {
  assert.equal(dayName("2026-12-04", 0), "Today");
  assert.equal(dayName("2026-12-05", 1), "Sat");
});

test("addRecent de-duplicates, orders newest first and caps the list", () => {
  const p = (name, lat) => ({ name, latitude: lat, longitude: 0 });
  let list = [];
  for (let i = 0; i < 7; i++) list = addRecent(list, p(`City${i}`, i));
  assert.equal(list.length, 5);
  assert.equal(list[0].name, "City6");
  list = addRecent(list, p("City4 again", 4));
  assert.equal(list[0].name, "City4 again");
  assert.equal(list.filter((x) => x.latitude === 4).length, 1);
});

import { airQualityUrl, aqiBand, daylightLength, daylightProgress, themeFor } from "../src/weather.js";

test("aqiBand follows the European AQI bands", () => {
  assert.equal(aqiBand(12).label, "Good");
  assert.equal(aqiBand(20).label, "Good");
  assert.equal(aqiBand(21).label, "Fair");
  assert.equal(aqiBand(75).label, "Poor");
  assert.equal(aqiBand(140).label, "Extremely poor");
  assert.equal(aqiBand(null).label, "Unavailable");
});

test("airQualityUrl requests current pollutants", () => {
  const u = new URL(airQualityUrl(54.57, -1.23));
  assert.match(u.searchParams.get("current"), /european_aqi/);
  assert.match(u.searchParams.get("current"), /pm2_5/);
});

test("daylight progress and length", () => {
  assert.equal(daylightProgress("2026-12-04T08:00", "2026-12-04T16:00", "2026-12-04T12:00"), 0.5);
  assert.equal(daylightProgress("2026-12-04T08:00", "2026-12-04T16:00", "2026-12-04T06:30"), 0);
  assert.equal(daylightProgress("2026-12-04T08:00", "2026-12-04T16:00", "2026-12-04T20:00"), 1);
  assert.equal(daylightLength("2026-12-04T08:12", "2026-12-04T15:41"), "7h 29m");
});

test("themeFor reflects real conditions", () => {
  assert.equal(themeFor(0, true), "clear");
  assert.equal(themeFor(63, true), "rain");
  assert.equal(themeFor(73, true), "snow");
  assert.equal(themeFor(95, true), "storm");
  assert.equal(themeFor(3, true), "cloud");
  assert.equal(themeFor(0, false), "night");
});
