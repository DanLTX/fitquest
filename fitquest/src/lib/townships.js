// Sime Darby Property townships used as playable zones.
// Centre coordinates: Wikipedia infoboxes (Dec 2026) unless marked `approx`.
// Park coordinates are approximate and used for the walk geofence only when
// DEMO_MODE is off: check them on Google Maps (right-click the park, copy lat,lng).
// Each township is one place with one park: residents compete and meet as a
// whole township (no sub-areas). Residential townships only: no business parks,
// malls, offices or industrial land. Parks are places residents walk and meet.

export const TOWNSHIPS = [
  {
    id: "elmina",
    name: "City of Elmina",
    short: "Elmina",
    area: "Shah Alam, Selangor",
    lat: 3.1992, lng: 101.5006,
    since: "Elmina Estate",
    fact: "Family township around the 300-acre Elmina Central Park, with about 90 km of walking and cycling tracks.",
    parks: [{ name: "Elmina Central Park", lat: 3.1955, lng: 101.5045, radius: 800 }],
  },
  {
    id: "bukit-raja",
    name: "Bandar Bukit Raja",
    short: "Bukit Raja",
    area: "Klang, Selangor",
    lat: 3.0905, lng: 101.4372, approx: true,
    since: "Bukit Raja Estate",
    fact: "Family township in Klang with a Town Park and lakeside walking loops.",
    parks: [{ name: "Bandar Bukit Raja Town Park", lat: 3.0935, lng: 101.4445, radius: 500, approx: true }],
  },
  {
    id: "serenia",
    name: "Serenia City",
    short: "Serenia",
    area: "Sepang, Selangor",
    lat: 2.8431, lng: 101.6966,
    fact: "Freehold township built around a central park near KLIA.",
    parks: [{ name: "Serenia Central Park", lat: 2.8445, lng: 101.6985, radius: 500, approx: true }],
  },
  {
    id: "bukit-jelutong",
    name: "Bukit Jelutong",
    short: "Jelutong",
    area: "Shah Alam, Selangor",
    lat: 3.1066, lng: 101.5276,
    since: "Bukit Jelutong Estate",
    fact: "Mature neighbourhood of landed homes with many small parks between the streets.",
    parks: [{ name: "Bukit Jelutong Eco Park", lat: 3.1042, lng: 101.5290, radius: 400, approx: true }],
  },
  {
    id: "ara-damansara",
    name: "Ara Damansara",
    short: "Ara",
    area: "Petaling Jaya, Selangor",
    lat: 3.1244, lng: 101.5831,
    fact: "Ara Damansara Park sits at the centre with a 2 km walking path.",
    parks: [{ name: "Ara Damansara Park", lat: 3.1235, lng: 101.5840, radius: 400, approx: true }],
  },
  {
    id: "putra-heights",
    name: "Putra Heights",
    short: "Putra",
    area: "Subang Jaya, Selangor",
    lat: 3.0644, lng: 101.5936,
    fact: "Recreational Linear Park and Community Park link the neighbourhoods.",
    parks: [{ name: "Putra Heights Recreational Linear Park", lat: 3.0630, lng: 101.5915, radius: 700, approx: true }],
  },
  {
    id: "denai-alam",
    name: "Denai Alam",
    short: "Denai",
    area: "Shah Alam, Selangor",
    lat: 3.1613, lng: 101.5113,
    fact: "Named for its 4.8 km of landscaped footpaths (denai).",
    parks: [{ name: "Denai Alam Footpath Loop", lat: 3.1620, lng: 101.5100, radius: 500, approx: true }],
  },
  {
    id: "melawati",
    name: "Melawati",
    short: "Melawati",
    area: "Ampang Jaya, Selangor",
    lat: 3.2213, lng: 101.7487,
    fact: "Hillside neighbourhood at the foot of Bukit Tabur, popular with morning hikers.",
    parks: [{ name: "Bukit Tabur Trailhead", lat: 3.2290, lng: 101.7500, radius: 400, approx: true }],
  },
  {
    id: "nilai-impian",
    name: "Nilai Impian",
    short: "Nilai",
    area: "Nilai, Negeri Sembilan",
    lat: 2.8250, lng: 101.7960, approx: true,
    fact: "Family township in Nilai with a lakeside park for evening walks.",
    parks: [{ name: "Nilai Impian Lake Park", lat: 2.8260, lng: 101.7975, radius: 400, approx: true }],
  },
];

export const townshipById = (id) => TOWNSHIPS.find((t) => t.id === id) ?? TOWNSHIPS[0];

// profiles.neighbourhood is a text column holding the township id. Older
// profiles stored "<townshipId>/<sub-area>"; the part after the slash is ignored.
export const encodeHome = (tid) => tid;
export function decodeHome(value) {
  const tid = String(value || "").split("/")[0];
  const t = TOWNSHIPS.find((x) => x.id === tid) ?? TOWNSHIPS[0];
  return { township: t, park: t.parks[0] };
}

// The park a township competes and meets in.
export const parkOf = (t) => t.parks[0];

// Project lat/lng into an SVG box (equirectangular is fine at this scale).
export function project(lat, lng, box = { w: 340, h: 300, pad: 26 }) {
  const lats = TOWNSHIPS.map((t) => t.lat), lngs = TOWNSHIPS.map((t) => t.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const sx = (box.w - box.pad * 2) / (maxLng - minLng);
  const sy = (box.h - box.pad * 2) / (maxLat - minLat);
  const s = Math.min(sx, sy);
  const ox = (box.w - (maxLng - minLng) * s) / 2, oy = (box.h - (maxLat - minLat) * s) / 2;
  return { x: ox + (lng - minLng) * s, y: box.h - (oy + (lat - minLat) * s) };
}
