# ☁️ Skye — weather for anywhere

**Live site: https://finlayharris888.github.io/skye-weather/**

A modern, free weather site where the sky behind the forecast matches the weather outside: falling rain, drifting snow, twinkling stars, rolling fog, golden-hour sunsets and lightning storms, all drawn live on a canvas.

## Features

- 🌍 **Works anywhere.** Search any city or place on Earth, or use your current location
- 🎨 **Living backgrounds.** 14 sky themes picked from the current conditions, day or night and sunrise or sunset. Rain and snow follow the real wind direction and intensity
- ⏱ **Next 24 hours** with a temperature curve, rain chances and sunrise/sunset markers
- 📅 **10-day forecast** with colour-coded temperature range bars
- 📊 **Detail tiles:** feels like, wind compass, sun arc, humidity and dew point, UV index, air quality (US AQI), precipitation, visibility, pressure
- 🔁 °C by default with a °F toggle, recent places, shareable URLs, auto-refresh, `/` to search
- ♿ Respects `prefers-reduced-motion`. Keyboard-navigable search

Preview any sky with `?sky=` followed by one of: `clear-day`, `clear-night`, `golden`, `partly-day`, `partly-night`, `cloudy-day`, `cloudy-night`, `fog-day`, `fog-night`, `rain-day`, `rain-night`, `snow-day`, `snow-night`, `storm`.

## Free, open APIs (no keys)

| What | API |
| --- | --- |
| Forecast | [Open-Meteo Forecast](https://open-meteo.com/en/docs) |
| Air quality | [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) |
| Place search | [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) |
| "Use my location" names | [BigDataCloud reverse geocoding](https://www.bigdatacloud.com/free-api/free-reverse-geocode-to-city-api) |

## Run locally

It's plain HTML, CSS and JavaScript with no build step:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

- `index.html` is the page
- `styles.css` holds the glass UI and sky palettes
- `app.js` handles data, rendering, search and units
- `sky.js` is the animated canvas sky (rain, snow, stars, clouds, fog, lightning)
- `icons.js` has the hand-drawn SVG weather icons
