# ⛅ Weather Now

**Live app:** https://shyamgunturi.github.io/weather/

A fast, accessible weather app with **live** current conditions, an hourly forecast for the next 24 hours, and a 7-day outlook for any city in the world. It's plain HTML, CSS and JavaScript modules, so there's no framework, no build step and no API key, and it runs anywhere a static site can be hosted.

> **Version 2 (December 2026).** The first version (2024, React) showed randomly generated numbers. I rebuilt it to use real forecast data from the Open-Meteo API, with a new interface, search suggestions and unit tests.

<p float="left">
  <img src="docs/screenshot.png" width="62%" alt="Weather Now on desktop" />
  <img src="docs/screenshot-mobile.png" width="30%" alt="Weather Now on mobile" />
</p>

## Features

- **City search with live suggestions**, debounced as you type, with full keyboard navigation (↓ ↑ Enter Esc)
- **Look that follows the weather:** the colour theme changes with the real conditions at the chosen place (clear, cloudy, rain, snow, storm or night)
- **24-hour chart:** temperature line with chance-of-rain bars
- **Air quality:** European AQI with its official bands, health advice and PM2.5, PM10, NO₂ and O₃ levels (Open-Meteo Air Quality API)
- **Daylight tracker:** sun position on today's arc, day length, sunrise and sunset
- **Favourite cities** with live temperatures, pinned with the ☆ button
- **Current conditions:** temperature, feels-like, wind speed and direction, humidity, precipitation, UV index, sunrise and sunset
- **Next 24 hours**, a scrollable strip with the chance of rain for each hour
- **7-day forecast** with highs and lows
- **Use my location** through the browser Geolocation API
- **°C / °F toggle** (wind switches between km/h and mph), remembered between visits
- **Recent searches** saved locally as one-tap chips
- **Day and night themes** that follow the local time at the chosen place
- **Accessible:** semantic landmarks, a live region for status messages, a skip link, visible focus styles and reduced-motion support
- **Robust:** input validation, friendly error messages, and protection against out-of-order responses (a slow earlier request can't overwrite a newer one)

## How it works

| File | Role |
|---|---|
| `src/weather.js` | Pure functions: API URL builders, WMO weather-code mapping, data shaping, formatting. No DOM, so it is fully unit tested in Node. |
| `src/app.js` | UI: search, suggestions, rendering, geolocation, local storage |
| `index.html`, `styles.css` | Responsive layout (CSS grid, glass-style cards), light and dark themes |
| `tests/weather.test.js` | 14 unit tests using Node's built-in test runner |

Data comes from two free Open-Meteo endpoints: the **Geocoding API** turns a city name into coordinates, and the **Forecast API** returns current, hourly and daily data in the place's own time zone.

## Run it

```bash
npx serve .        # or any static server, then open the printed URL
npm test           # 14 tests, no dependencies needed
```

The app uses ES modules, so open it through a local server rather than straight from `file://`.

**Deploy:** push to GitHub, then go to *Settings → Pages → Deploy from branch → `main` / root*. No build is needed.

## Credits

Weather and air-quality data by [Open-Meteo.com](https://open-meteo.com/), licensed under CC BY 4.0.
