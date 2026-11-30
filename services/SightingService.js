import { API_URL } from "../config";
import { getAuthHeader } from "./authHeader";

export async function getSightings() {
  try {
    const authHeader = await getAuthHeader();
    const res = await fetch(`${API_URL}/api/sightings/`, {
      headers: authHeader,
    });

    if (!res.ok) return [];

    return await res.json();
  } catch (err) {
    console.log("getSightings error:", err);
    return [];
  }
}

function toCoord(value, limit) {
  const n = typeof value === "string" ? parseFloat(value) : value;
  return typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= limit
    ? n
    : null;
}

// Turn raw API sightings into map-ready pins. Sightings without usable
// coordinates are dropped: passing null/NaN/string coordinates to a native
// <Marker> crashes the map, and Leaflet throws on them too.
export function toMapSightings(data) {
  return (Array.isArray(data) ? data : [])
    .map((s, index) => {
      const latitude = toCoord(s?.location?.latitude, 90);
      const longitude = toCoord(s?.location?.longitude, 180);
      return {
        id: index,
        image: s.image,
        prediction: s.prediction,
        species: s.prediction?.top?.species || "Unknown species",
        date: s.date,
        description: s.description,
        location: s.location,
        latitude,
        longitude,
      };
    })
    .filter((s) => s.latitude !== null && s.longitude !== null);
}
