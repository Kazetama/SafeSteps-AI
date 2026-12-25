import type { GempaData } from "./bmkg";
import type { ThreatLevel } from "@/lib/geo";

export interface UserGpsContext {
  lat: number;
  lon: number;
  areaName?: string;
  distanceKm: number;
  directionFromEpicenter: string;
  threatLevel: ThreatLevel;
  hasTsunamiRisk: boolean;
}

export interface QuickProfile {
  house_type?: string;
  has_elderly: boolean;
  has_infant: boolean;
}

export interface AIRequestBody {
  gempa: GempaData;
  gps: UserGpsContext;
  profile?: QuickProfile;
}

export interface AIResponse {
  title: string;
  summary: string;
  instructions: string[];
  isFallback?: boolean;
  model?: string;
  error?: string;
}
