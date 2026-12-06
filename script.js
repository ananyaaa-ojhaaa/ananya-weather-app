'use strict';

// ---------- 1. SETTINGS ----------
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const RECENT_KEY = 'ananya-recent-cities';

// The API gives a number for the weather. This table turns it into text and an icon.
const WEATHER_CODES = {
  0: ['☀️', 'Clear sky'], 1: ['🌤️', 'Mostly clear'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Cloudy'],
  45: ['🌫️', 'Fog'], 48: ['🌫️', 'Icy fog'],
  51: ['🌦️', 'Light drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌦️', 'Heavy drizzle'],
  61: ['🌧️', 'Light rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'],
  71: ['🌨️', 'Light snow'], 73: ['🌨️', 'Snow'], 75: ['🌨️', 'Heavy snow'],
  80: ['🌦️', 'Rain showers'], 81: ['🌧️', 'Strong showers'], 82: ['⛈️', 'Violent showers'],
  95: ['⛈️', 'Thunderstorm'], 96: ['⛈️', 'Thunderstorm with hail'], 99: ['⛈️', 'Severe thunderstorm']
};
function describe(code) { return WEATHER_CODES[code] || ['🌡️', 'Unknown weather']; }

// ---------- 2. PAGE ELEMENTS AND STATE ----------
const form = document.getElementById('search-form');
const cityInput = document.getElementById('city');
const searchBtn = document.getElementById('search-btn');
const message = document.getElementById('message');
const currentBox = document.getElementById('current');
const forecastBox = document.getElementById('forecast-box');
const recentBox = document.getElementById('recent');
let unit = 'celsius';
let lastPlace = null;   // remembers the last city so the unit switch can reload it

// ---------- 3. TALKING TO THE API ----------
// Helper: fetch a URL and return JSON. If the server answers with an error, throw one.
async function fetchJSON(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('The weather service is not responding right now (code ' + response.status + ').');
  }
  return response.json();
}

// Step 1: city name -> latitude and longitude
async function getPlace(cityName) {
  const data = await fetchJSON(GEO_URL + '?name=' + encodeURIComponent(cityName) + '&count=1&language=en&format=json');
  if (!data.results || data.results.length === 0) {
    throw new Error('We could not find "' + cityName + '". Please check the spelling.');
  }
  return data.results[0];
}

// Step 2: latitude and longitude -> weather
async function getWeather(place) {
  const url = WEATHER_URL +
    '?latitude=' + place.latitude + '&longitude=' + place.longitude +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
    '&forecast_days=5&timezone=auto&temperature_unit=' + unit;
  return fetchJSON(url);
}

// ---------- 4. SHOWING THE RESULT ----------
function setMessage(text, isError) {
  message.textContent = text;
  message.className = isError ? 'error' : '';
}

function showWeather(place, data) {
  const now = data.current;                       // nested object: current weather
  const units = data.current_units;               // nested object: units such as "°C"
  const [icon, summary] = describe(now.weather_code);

  const where = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
  document.getElementById('place').textContent = where;
  document.getElementById('icon').textContent = icon;
  document.getElementById('temp').textContent = Math.round(now.temperature_2m) + units.temperature_2m;
  document.getElementById('summary').textContent = summary;
  document.getElementById('feels').textContent = Math.round(now.apparent_temperature) + units.apparent_temperature;
  document.getElementById('humidity').textContent = now.relative_humidity_2m + units.relative_humidity_2m;
  document.getElementById('wind').textContent = now.wind_speed_10m + ' ' + units.wind_speed_10m;
  currentBox.hidden = false;

  // The daily forecast is a set of arrays: one value per day in each array
  const daily = data.daily;
  const list = document.getElementById('forecast');
  list.textContent = '';
  daily.time.forEach(function (date, i) {
    const item = document.createElement('li');

    const day = document.createElement('div');
    day.className = 'day';
    day.textContent = new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

    const dayIcon = document.createElement('div');
    dayIcon.className = 'ic';
    dayIcon.textContent = describe(daily.weather_code[i])[0];

    const range = document.createElement('div');
    range.textContent = Math.round(daily.temperature_2m_max[i]) + '° / ' + Math.round(daily.temperature_2m_min[i]) + '°';

    item.append(day, dayIcon, range);
    list.appendChild(item);
  });
  forecastBox.hidden = false;
}

// ---------- 5. RECENT SEARCHES (localStorage) ----------
function getRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (error) { return []; }
}
function addRecent(name) {
  let recent = getRecent().filter(function (c) { return c.toLowerCase() !== name.toLowerCase(); });
  recent.unshift(name);
  recent = recent.slice(0, 5);                     // keep only the latest 5
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (error) { /* ignore */ }
  drawRecent();
}
function drawRecent() {
  recentBox.textContent = '';
  getRecent().forEach(function (name) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = name;
    chip.dataset.city = name;
    recentBox.appendChild(chip);
  });
}

// ---------- 6. THE MAIN FUNCTION ----------
async function searchCity(cityName) {
  setMessage('Loading weather for ' + cityName + '...', false);
  searchBtn.disabled = true;
  try {
    lastPlace = await getPlace(cityName);
    const data = await getWeather(lastPlace);
    showWeather(lastPlace, data);
    addRecent(lastPlace.name);
    setMessage('', false);
  } catch (error) {
    currentBox.hidden = true;
    forecastBox.hidden = true;
    // A TypeError from fetch means there was no internet connection
    if (error instanceof TypeError) {
      setMessage('Network problem. Please check your internet and try again.', true);
    } else {
      setMessage(error.message, true);
    }
  } finally {
    searchBtn.disabled = false;
  }
}

// ---------- 7. EVENTS ----------
form.addEventListener('submit', function (event) {
  event.preventDefault();
  const name = cityInput.value.trim();
  if (name) searchCity(name);
});

recentBox.addEventListener('click', function (event) {      // one listener for all chips
  const city = event.target.dataset.city;
  if (!city) return;
  cityInput.value = city;
  searchCity(city);
});

document.querySelector('.units').addEventListener('click', function (event) {
  const chosen = event.target.dataset.unit;
  if (!chosen || chosen === unit) return;
  unit = chosen;
  document.querySelectorAll('.units button').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.dataset.unit === unit));
  });
  if (lastPlace) searchCity(lastPlace.name);                // reload in the new unit
});

// ---------- 8. START ----------
drawRecent();
const first = getRecent()[0] || 'Delhi';
cityInput.value = first;
searchCity(first);
