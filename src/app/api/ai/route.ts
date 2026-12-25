import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";
import type { AIRequestBody, AIResponse } from "@/types/ai";

const MODEL_NAME = "gemini-2.5-flash";

export async function POST(req: NextRequest) {
  let fallbackDistance = 0;
  let fallbackLevel = "WASPADA";
  let fallbackTsunami = false;
  let fallbackArea = "lokasi Anda";

  try {
    const body: AIRequestBody = await req.json();
    const { gempa, gps, profile } = body;

    if (!gempa || !gps) {
      return NextResponse.json<AIResponse>(
        {
          title: "Data Tidak Lengkap",
          summary: "Data gempa dan lokasi GPS wajib tersedia.",
          instructions: [],
          error: "Data gempa dan lokasi GPS wajib tersedia.",
        },
        { status: 400 }
      );
    }

    fallbackDistance = gps.distanceKm;
    fallbackLevel = gps.threatLevel;
    fallbackTsunami = gps.hasTsunamiRisk;
    fallbackArea = gps.areaName || "lokasi Anda";

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY belum diatur di environment.");
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const generationConfig = {
      responseMimeType: "application/json",
      maxOutputTokens: 360,
      temperature: 0.6,
    };

    const lokasiLabel = gps.areaName
      ? `${gps.areaName} (${gps.distanceKm} km ${gps.directionFromEpicenter} dr pusat)`
      : `${gps.distanceKm} km ${gps.directionFromEpicenter} dr pusat`;

    const extraParts = [
      profile?.house_type ? `bangunan: ${profile.house_type}` : null,
      profile?.has_elderly ? "ada lansia" : null,
      profile?.has_infant ? "ada bayi/balita" : null,
    ].filter(Boolean);

    const extraNote = extraParts.length > 0 ? extraParts.join(", ") : "umum";

    // Aturan tegas berbasis jarak agar AI tidak panik/suruh evakuasi saat user sangat jauh
    const ruleByLevel =
      gps.threatLevel === "BAHAYA"
        ? "DEKAT/BAHAYA: User terancam langsung. Beri 3 aksi penyelamatan nyawa segera (evakuasi/berlindung/tsunami/lansia/bayi)."
        : gps.threatLevel === "WASPADA"
          ? "MENENGAH/WASPADA: Guncangan mungkin terasa. Beri 3 aksi siaga proporsional (jauhi benda jatuh, siap jalur keluar, pantau susulan)."
          : "JAUH/AMAN: User sangat jauh & TIDAK terdampak gempa ini. Tegaskan aman & TIDAK perlu evakuasi/cek retakan bangunan. Beri 3 poin relevan untuk kondisi jauh (aktivitas normal, cek kabar kerabat dekat pusat gempa jika ada, edukasi singkat kesiapsiagaan umum).";

    const prompt = `Asisten keselamatan gempa Indonesia. Balas HANYA JSON valid: {"title":"judul singkat maks 6 kata","summary":"ringkasan kondisi user maks 22 kata","instructions":["poin 1","poin 2","poin 3"]} (maks 16 kata/poin).
Status: ${gps.threatLevel}. Jarak user: ${lokasiLabel}.
Gempa: M${gempa.Magnitude}, ${gempa.Kedalaman}, ${gempa.Wilayah}, ${gempa.Potensi}.
Profil: ${extraNote}.
Aturan wajib: ${ruleByLevel}`;

    const model = genAI.getGenerativeModel({ model: MODEL_NAME, generationConfig });
    let parsed: { title?: unknown; summary?: unknown; instructions?: unknown } | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await model.generateContent(prompt);
        const text = result.response.text().trim();
        const cleanJson = text.replace(/```json/g, "").replace(/```/g, "").trim();
        parsed = JSON.parse(cleanJson);
        break;
      } catch (e) {
        lastError = e;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 700));
        }
      }
    }

    if (
      !parsed ||
      typeof parsed.title !== "string" ||
      typeof parsed.summary !== "string" ||
      !Array.isArray(parsed.instructions) ||
      parsed.instructions.length === 0
    ) {
      throw lastError instanceof Error ? lastError : new Error("Format respons AI tidak valid.");
    }

    return NextResponse.json<AIResponse>({
      title: parsed.title.trim(),
      summary: parsed.summary.trim(),
      instructions: parsed.instructions.slice(0, 3).map(String),
      isFallback: false,
      model: MODEL_NAME,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan pada AI.";
    console.error("[AI Route Error]:", message);

    if (fallbackLevel === "AMAN") {
      return NextResponse.json<AIResponse>(
        {
          title: "Lokasi Aman — Tidak Perlu Evakuasi",
          summary: `${fallbackArea} berjarak ${fallbackDistance} km dari pusat gempa dan tidak terdampak langsung.`,
          instructions: [
            "Lanjutkan aktivitas seperti biasa karena jarak lokasi Anda sangat jauh dari pusat gempa.",
            "Jika memiliki keluarga di dekat wilayah pusat gempa, hubungi mereka untuk memastikan keselamatan.",
            "Tetap simpan informasi kesiapsiagaan bencana sebagai langkah pencegahan jangka panjang.",
          ],
          isFallback: true,
          error: message,
        },
        { status: 200 }
      );
    }

    const fallbackInstructions = fallbackTsunami
      ? [
          "Segera jauhi pantai dan bergerak cepat menuju dataran tinggi yang aman.",
          "Jangan menunggu air surut; prioritaskan membawa keluarga rentan & Tas Siaga.",
          "Pantau sirine evakuasi dan peringatan tsunami resmi dari BMKG.",
        ]
      : fallbackLevel === "BAHAYA"
        ? [
            "Segera berlindung di bawah meja kokoh, lindungi kepala & jauhi kaca.",
            "Keluar ke lapangan terbuka setelah guncangan reda; jangan gunakan lift.",
            "Waspadai gempa susulan, bawa Tas Siaga Bencana, dan pantau BMKG.",
          ]
        : [
            `Posisi Anda ~${fallbackDistance} km dari pusat gempa; tetap tenang dan waspadai guncangan.`,
            "Jauhi lemari tinggi atau kaca dan kenali jalur keluar terdekat dari ruangan Anda.",
            "Pantau pembaruan resmi BMKG untuk kemungkinan gempa susulan.",
          ];

    return NextResponse.json<AIResponse>(
      {
        title:
          fallbackLevel === "BAHAYA"
            ? "Bahaya Tinggi — Bertindak Segera"
            : "Waspada — Siaga Guncangan",
        summary: `Posisi Anda ${fallbackDistance} km dari pusat gempa. Ikuti langkah keselamatan berikut.`,
        instructions: fallbackInstructions,
        isFallback: true,
        error: message,
      },
      { status: 200 }
    );
  }
}
