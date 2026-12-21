// Live conditions from Open-Meteo (free, no key). Only township centre
// coordinates are sent, never the user's position.
const cache = new Map();

export async function getConditions(t) {
  const hit = cache.get(t.id);
  if (hit && Date.now() - hit.at < 15 * 60e3) return hit.data;
  const q = `latitude=${t.lat}&longitude=${t.lng}&timezone=Asia%2FKuala_Lumpur&forecast_days=2`;
  const [w, a] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,apparent_temperature,uv_index,precipitation,weather_code&hourly=apparent_temperature,uv_index,precipitation_probability`).then((r) => r.json()),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm2_5,us_aqi`).then((r) => r.json()).catch(() => null),
  ]);
  const now = new Date();
  const hours = (w.hourly?.time ?? []).map((time, i) => ({
    time: new Date(time),
    feels: w.hourly.apparent_temperature[i],
    uv: w.hourly.uv_index[i],
    rain: w.hourly.precipitation_probability[i],
  })).filter((h) => h.time >= new Date(now.getTime() - 30 * 60e3)).slice(0, 16);
  const data = {
    temp: w.current?.temperature_2m,
    feels: w.current?.apparent_temperature,
    uv: w.current?.uv_index,
    aqi: a?.current?.us_aqi ?? null,
    pm25: a?.current?.pm2_5 ?? null,
    hours,
  };
  cache.set(t.id, { at: Date.now(), data });
  return data;
}

// Heat risk for walking, from feels-like temperature (°C) and UV.
export function heatLevel(feels, uv = 0) {
  if (feels >= 41 || uv >= 9) return { key: "bad", label: "Too hot to walk", tone: "red" };
  if (feels >= 35 || uv >= 6) return { key: "warm", label: "Hot: shade and water", tone: "heat" };
  return { key: "ok", label: "Good to walk", tone: "green" };
}

export function aqiLevel(aqi) {
  if (aqi == null) return null;
  if (aqi > 150) return { label: `Air ${aqi}: unhealthy, train indoors`, tone: "red" };
  if (aqi > 100) return { label: `Air ${aqi}: sensitive groups take care`, tone: "heat" };
  if (aqi > 50) return { label: `Air ${aqi}: moderate`, tone: "heat" };
  return { label: `Air ${aqi}: good`, tone: "green" };
}

// Best walking window in the next daylight hours: lowest feels-like, low rain.
export function bestWindow(hours) {
  const day = hours.filter((h) => { const hr = h.time.getHours(); return hr >= 6 && hr <= 21; });
  if (!day.length) return null;
  const score = (h) => h.feels + (h.rain > 50 ? 6 : 0) + Math.max(0, h.uv - 5);
  return day.reduce((b, h) => (score(h) < score(b) ? h : b));
}
