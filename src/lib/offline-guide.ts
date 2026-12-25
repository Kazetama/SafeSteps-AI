import type { QuickProfile } from "@/types/ai";
import type { ThreatAssessment } from "@/lib/geo";

export interface OfflineGuideResult {
  title: string;
  summary: string;
  instructions: string[];
}

/**
 * Protokol darurat standar BNPB/BMKG yang berjalan 100% OFFLINE tanpa sinyal & tanpa AI.
 * Menyesuaikan secara dinamis berdasarkan konteks bangunan, kelompok rentan, dan status guncangan.
 */
export function buildOfflineGuide(params: {
  profile: QuickProfile;
  threat: ThreatAssessment | null;
  feelingQuakeNow: boolean;
}): OfflineGuideResult {
  const { profile, threat, feelingQuakeNow } = params;
  const house = profile.house_type || "Rumah";

  const familySuffix =
    profile.has_elderly && profile.has_infant
      ? " Prioritaskan menggendong bayi dan mendampingi lansia."
      : profile.has_elderly
        ? " Dampingi lansia dengan tenang dan jangan terburu-buru di tangga."
        : profile.has_infant
          ? " Gendong dan lindungi kepala bayi/balita sepanjang evakuasi."
          : "";

  // Jika user merasa guncangan sekarang saat offline ATAU status terakhir BAHAYA/tsunami
  if (feelingQuakeNow || threat?.level === "BAHAYA") {
    if (house === "Area Pantai" || threat?.hasTsunamiRisk) {
      return {
        title: "DARURAT OFFLINE — Evakuasi Tsunami",
        summary:
          "Tanpa sinyal, gunakan aturan 20-20-20: guncangan >20 detik di pesisir berarti segera ke tempat tinggi!",
        instructions: [
          `Segera jauhi pantai, muara sungai, dan dataran rendah menuju bukit atau lantai atas bangunan kokoh.${familySuffix}`,
          "Jangan menunggu sirine atau sinyal internet; bergerak cepat saat guncangan mulai mereda.",
          "Bertahan di tempat tinggi minimal 2 jam hingga kondisi dinyatakan aman oleh petugas setempat.",
        ],
      };
    }

    if (house === "Gedung Tinggi") {
      return {
        title: "DARURAT OFFLINE — Gedung Bertingkat",
        summary:
          "Lindungi diri di dalam ruangan selama guncangan, lalu evakuasi melalui tangga darurat.",
        instructions: [
          "Lakukan Drop-Cover-Hold: merunduk di bawah meja kokoh, lindungi kepala/leher, jauhi jendela kaca.",
          `DILARANG menggunakan lift; keluar lewat tangga darurat setelah guncangan berhenti.${familySuffix}`,
          "Menuju titik kumpul terbuka yang jauh dari kaca gedung dan waspadai gempa susulan.",
        ],
      };
    }

    if (house === "Luar Ruangan") {
      return {
        title: "DARURAT OFFLINE — Area Terbuka",
        summary:
          "Anda sudah di luar ruangan; hindari benda yang berpotensi roboh di sekitar Anda.",
        instructions: [
          `Menjauh dari gedung, tembok, tiang listrik, papan reklame, dan pohon besar menuju tanah lapang.${familySuffix}`,
          "Merunduk dan lindungi kepala dengan tangan atau tas sampai guncangan benar-benar berhenti.",
          "Jangan masuk kembali ke bangunan sebelum memastikan tidak ada retakan struktur atau kebocoran gas.",
        ],
      };
    }

    // Default Rumah / dalam ruangan
    return {
      title: "DARURAT OFFLINE — Berlindung & Evakuasi",
      summary:
        "Mode darurat tanpa sinyal aktif. Ikuti protokol keselamatan standar BNPB berikut segera.",
      instructions: [
        "Berlindung di bawah meja kokoh atau merapat ke dinding penyangga, lindungi kepala dan jauhi kaca/lemari.",
        `Saat guncangan mereda, segera keluar ke ruang terbuka sambil membawa Tas Siaga Bencana.${familySuffix}`,
        "Matikan kompor/sumber gas jika aman dijangkau dan waspadai gempa susulan di luar ruangan.",
      ],
    };
  }

  // Offline tapi data BMKG terakhir menunjukkan jauh/aman dan tidak merasakan guncangan sekarang
  if (threat?.level === "AMAN") {
    return {
      title: "Mode Offline — Data Terakhir Aman",
      summary: `Tidak ada sinyal internet. Berdasarkan data BMKG terakhir yang tersimpan, lokasi Anda (${threat.distanceKm} km) jauh dari pusat gempa.`,
      instructions: [
        "Jika tidak merasakan guncangan saat ini, tetap tenang dan nyalakan kembali sinyal saat tersedia untuk pembaruan BMKG.",
        "Jika tiba-tiba merasakan guncangan, tekan tombol 'Guncangan Terasa Sekarang' di atas untuk panduan darurat instan.",
        "Pastikan baterai ponsel hemat dan Tas Siaga Bencana tetap mudah dijangkau.",
      ],
    };
  }

  // Offline umum (belum pernah memuat BMKG atau status terakhir WASPADA)
  return {
    title: "Mode Offline — Panduan Siaga Gempa",
    summary:
      "Perangkat tidak terhubung internet. Panduan keselamatan darurat tetap siap digunakan tanpa sinyal.",
    instructions: [
      `Jika guncangan terjadi di ${house}, segera merunduk di bawah meja kokoh, lindungi kepala, dan jauhi kaca.${familySuffix}`,
      "Setelah guncangan reda, keluar ke area terbuka (jangan pakai lift) dan jauhi pantai bila guncangan terasa lama.",
      "Gunakan tombol Peluit SOS Darurat di bawah jika membutuhkan bantuan tim penyelamat di sekitar Anda.",
    ],
  };
}
