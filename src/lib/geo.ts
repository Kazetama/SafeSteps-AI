import type { GempaData } from "@/types/bmkg";

export type ThreatLevel = "BAHAYA" | "WASPADA" | "AMAN";

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface ThreatAssessment {
  level: ThreatLevel;
  distanceKm: number;
  directionFromEpicenter: string;
  hasTsunamiRisk: boolean;
  magnitude: number;
  depthKm: number | null;
  headline: string;
  summary: string;
}

export function parseBmkgCoordinates(gempa: GempaData): Coordinates | null {
  if (gempa.Coordinates) {
    const parts = gempa.Coordinates.split(",").map((s) => parseFloat(s.trim()));
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      return { lat: parts[0], lon: parts[1] };
    }
  }

  // Fallback parse Lintang & Bujur (e.g. "2.28 LS", "98.71 BT")
  const latMatch = gempa.Lintang?.match(/([\d.]+)\s*(LU|LS)/i);
  const lonMatch = gempa.Bujur?.match(/([\d.]+)\s*(BT|BB)/i);
  if (latMatch && lonMatch) {
    const lat = parseFloat(latMatch[1]) * (latMatch[2].toUpperCase() === "LS" ? -1 : 1);
    const lon = parseFloat(lonMatch[1]) * (lonMatch[2].toUpperCase() === "BB" ? -1 : 1);
    if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
      return { lat, lon };
    }
  }

  return null;
}

export function calculateDistanceKm(a: Coordinates, b: Coordinates): number {
  const R = 6371; // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLon * sinDLon;

  return Math.round(R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function getCompassDirection(from: Coordinates, to: Coordinates): string {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const dLon = toRad(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(dLon);

  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const dirs = [
    "Utara",
    "Timur Laut",
    "Timur",
    "Tenggara",
    "Selatan",
    "Barat Daya",
    "Barat",
    "Barat Laut",
  ];
  return dirs[Math.round(bearing / 45) % 8];
}

export function assessThreat(gempa: GempaData, userCoords: Coordinates): ThreatAssessment {
  const epicenter = parseBmkgCoordinates(gempa);
  const distanceKm = epicenter ? calculateDistanceKm(epicenter, userCoords) : 0;
  const directionFromEpicenter = epicenter
    ? getCompassDirection(epicenter, userCoords)
    : "-";

  const magnitude = parseFloat(gempa.Magnitude) || 0;
  const depthMatch = gempa.Kedalaman?.match(/(\d+)/);
  const depthKm = depthMatch ? parseInt(depthMatch[1], 10) : null;

  const potensiLower = (gempa.Potensi || "").toLowerCase();
  const hasTsunamiRisk =
    potensiLower.includes("tsunami") && !potensiLower.includes("tidak berpotensi");

  const isShallow = depthKm !== null && depthKm <= 60;

  let level: ThreatLevel = "AMAN";

  if (
    (hasTsunamiRisk && distanceKm <= 350) ||
    (magnitude >= 6.0 && distanceKm <= 150) ||
    (magnitude >= 5.0 && distanceKm <= 75 && isShallow) ||
    distanceKm <= 35
  ) {
    level = "BAHAYA";
  } else if (
    hasTsunamiRisk ||
    (magnitude >= 6.0 && distanceKm <= 350) ||
    (magnitude >= 5.0 && distanceKm <= 200) ||
    distanceKm <= 100
  ) {
    level = "WASPADA";
  }

  let headline = "AMAN / TERPANTAU";
  let summary = `Posisi GPS Anda sekitar ${distanceKm} km di arah ${directionFromEpicenter} dari pusat gempa M${gempa.Magnitude}. Risiko dampak langsung rendah, tetap pantau informasi BMKG.`;

  if (level === "BAHAYA") {
    headline = hasTsunamiRisk
      ? "BAHAYA TINGGI — POTENSI TSUNAMI"
      : "BAHAYA TINGGI — EVAKUASI SEGERA";
    summary = hasTsunamiRisk
      ? `Posisi Anda ${distanceKm} km dari pusat gempa M${gempa.Magnitude} yang berpotensi tsunami. Segera jauhi pantai dan cari tempat tinggi!`
      : `Posisi Anda sangat dekat (${distanceKm} km) dengan pusat gempa M${gempa.Magnitude} (${gempa.Kedalaman}). Berlindung segera dan waspadai gempa susulan kuat!`;
  } else if (level === "WASPADA") {
    headline = "WASPADA — SIAGA GUNCANGAN";
    summary = `Posisi Anda ${distanceKm} km di arah ${directionFromEpicenter} dari pusat gempa M${gempa.Magnitude}. Guncangan mungkin terasa, siapkan langkah evakuasi.`;
  }

  return {
    level,
    distanceKm,
    directionFromEpicenter,
    hasTsunamiRisk,
    magnitude,
    depthKm,
    headline,
    summary,
  };
}
