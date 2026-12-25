"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Activity,
  AlertTriangle,
  Baby,
  Check,
  Compass,
  Copy,
  Crosshair,
  Download,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import type { GempaData } from "@/types/bmkg";
import type { AIResponse, QuickProfile } from "@/types/ai";
import {
  assessThreat,
  type Coordinates,
  type ThreatAssessment,
} from "@/lib/geo";
import { buildOfflineGuide } from "@/lib/offline-guide";

type GpsStatus = "requesting" | "granted" | "denied" | "unsupported" | "error";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const BUILDING_CHIPS = [
  "Rumah",
  "Gedung Tinggi",
  "Area Pantai",
  "Luar Ruangan",
];

const EMERGENCY_BAG_ITEMS = [
  "Air minum & makanan tahan lama (3 hari)",
  "Kotak P3K & obat-obatan pribadi",
  "Senter, baterai cadangan & powerbank",
  "Dokumen penting (KTP, KK, ijazah) dalam plastik kedap air",
  "Uang tunai secukupnya & peluit darurat",
];

const EMERGENCY_NUMBERS = [
  { label: "Darurat", number: "112" },
  { label: "BNPB", number: "117" },
  { label: "Basarnas", number: "115" },
];

export default function HomePage() {
  // Network & PWA state
  const [isOffline, setIsOffline] = useState(false);
  const [swReady, setSwReady] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [offlineBypassGps, setOfflineBypassGps] = useState(false);
  const [feelingQuakeNow, setFeelingQuakeNow] = useState(false);

  // SOS Audio Whistle state (100% offline via Web Audio API)
  const [sosActive, setSosActive] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sosTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // GPS state
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("requesting");
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [areaName, setAreaName] = useState<string | null>(null);

  // BMKG state
  const [gempa, setGempa] = useState<GempaData | null>(null);
  const [gempaFromCache, setGempaFromCache] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [fetchingGempa, setFetchingGempa] = useState(true);
  const [gempaError, setGempaError] = useState<string | null>(null);

  // Optional 1-tap profile (persisted locally, zero typing)
  const [quickProfile, setQuickProfile] = useState<QuickProfile>({
    house_type: undefined,
    has_elderly: false,
    has_infant: false,
  });
  const [profileDirty, setProfileDirty] = useState(false);

  // AI state
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiTitle, setAiTitle] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [instructions, setInstructions] = useState<string[]>([]);
  const [isFallback, setIsFallback] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Checklist state
  const [bagChecked, setBagChecked] = useState<Record<string, boolean>>({});

  // Track last auto-triggered key to avoid duplicate token usage
  const lastFetchedKeyRef = useRef<string | null>(null);

  const threat: ThreatAssessment | null = useMemo(() => {
    if (!gempa || !coords) return null;
    return assessThreat(gempa, coords);
  }, [gempa, coords]);

  // Dynamic instant offline guide (0 ms, works completely without signal)
  const offlineGuide = useMemo(() => {
    return buildOfflineGuide({
      profile: quickProfile,
      threat,
      feelingQuakeNow,
    });
  }, [quickProfile, threat, feelingQuakeNow]);

  // Stop SOS audio cleanly
  const stopSosWhistle = useCallback(() => {
    if (sosTimerRef.current) {
      clearInterval(sosTimerRef.current);
      sosTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setSosActive(false);
  }, []);

  // Toggle loud 3000Hz SOS Morse whistle (... --- ...) using Web Audio API (100% offline)
  const toggleSosWhistle = useCallback(() => {
    if (sosActive) {
      stopSosWhistle();
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const playSosPattern = () => {
        if (!audioCtxRef.current) return;
        const now = ctx.currentTime;
        // Morse SOS: 3 short (0.15s), 3 long (0.45s), 3 short (0.15s)
        const pattern = [
          0.15, 0.15, 0.15,
          0.45, 0.45, 0.45,
          0.15, 0.15, 0.15,
        ];
        let offset = 0;

        for (const dur of pattern) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(3000, now + offset);
          gain.gain.setValueAtTime(0.9, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.01, now + offset + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + dur);
          offset += dur + 0.14;
        }
      };

      playSosPattern();
      sosTimerRef.current = setInterval(playSosPattern, 4200);
      setSosActive(true);
    } catch {
      setSosActive(false);
    }
  }, [sosActive, stopSosWhistle]);

  useEffect(() => {
    return () => stopSosWhistle();
  }, [stopSosWhistle]);

  const requestGps = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setGpsStatus("unsupported");
      setGpsErrorMsg("Perangkat atau browser Anda tidak mendukung GPS.");
      return;
    }

    setGpsStatus("requesting");
    setGpsErrorMsg(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        setCoords(nextCoords);
        setAccuracyMeters(Math.round(pos.coords.accuracy));

        // Cache last known GPS locally for offline emergency fallback
        try {
          localStorage.setItem("safesteps_last_coords", JSON.stringify(nextCoords));
        } catch {
          // ignore
        }

        // Only reverse-geocode if online (max 1.5s timeout so AI isn't delayed)
        if (navigator.onLine) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 1500);
            const res = await fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${nextCoords.lat}&longitude=${nextCoords.lon}&localityLanguage=id`,
              { signal: controller.signal }
            );
            clearTimeout(timer);
            if (res.ok) {
              const geo = await res.json();
              const label = [geo.city || geo.locality, geo.principalSubdivision]
                .filter(Boolean)
                .join(", ");
              if (label) {
                setAreaName(label);
                try {
                  localStorage.setItem("safesteps_last_area", label);
                } catch {
                  // ignore
                }
              }
            }
          } catch {
            // Coordinates still work cleanly without reverse geocoding
          }
        }

        setGpsStatus("granted");
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus("denied");
          setGpsErrorMsg(
            "Akses GPS ditolak. Izinkan akses lokasi di browser agar sistem dapat mendeteksi bahaya gempa secara otomatis."
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsStatus("error");
          setGpsErrorMsg(
            "Sinyal GPS terlalu lama merespons. Pastikan GPS/Lokasi perangkat menyala lalu coba lagi."
          );
        } else {
          setGpsStatus("error");
          setGpsErrorMsg(
            "Lokasi GPS tidak tersedia saat ini. Pastikan layanan lokasi perangkat aktif."
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 30000,
      }
    );
  }, []);

  const fetchGempa = useCallback(async () => {
    setFetchingGempa(true);
    setGempaError(null);
    try {
      const response = await fetch(
        "https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json",
        { cache: "no-store" }
      );
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data = await response.json();
      if (!data?.Infogempa?.gempa) throw new Error("Format data BMKG tidak sesuai");

      const latest: GempaData = data.Infogempa.gempa;
      const syncedNow = new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });

      setGempa(latest);
      setGempaFromCache(false);
      setLastSyncedAt(syncedNow);

      // Persist latest BMKG data locally for offline use
      try {
        localStorage.setItem(
          "safesteps_last_gempa",
          JSON.stringify({ gempa: latest, syncedAt: syncedNow })
        );
      } catch {
        // ignore
      }
    } catch (error) {
      console.error("Error fetching gempa:", error);
      // Fallback to locally cached BMKG snapshot if offline
      try {
        const cached = localStorage.getItem("safesteps_last_gempa");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.gempa) {
            setGempa(parsed.gempa);
            setGempaFromCache(true);
            setLastSyncedAt(parsed.syncedAt || null);
            return;
          }
        }
      } catch {
        // ignore
      }
      setGempaError("Tidak ada sinyal untuk memuat data gempa BMKG terbaru.");
    } finally {
      setFetchingGempa(false);
    }
  }, []);

  const generateAiPlan = useCallback(
    async (
      currentGempa: GempaData,
      currentCoords: Coordinates,
      currentThreat: ThreatAssessment,
      currentProfile: QuickProfile,
      currentArea: string | null,
      forceRefresh = false
    ) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      const cacheKey = JSON.stringify({
        dt: currentGempa.DateTime,
        lat: currentCoords.lat.toFixed(2),
        lon: currentCoords.lon.toFixed(2),
        p: currentProfile,
      });

      if (!forceRefresh && lastFetchedKeyRef.current === cacheKey) return;

      if (!forceRefresh) {
        try {
          const cached = sessionStorage.getItem(`safesteps_ai_v2_${cacheKey}`);
          if (cached) {
            const parsed: AIResponse = JSON.parse(cached);
            if (Array.isArray(parsed.instructions) && parsed.instructions.length > 0) {
              lastFetchedKeyRef.current = cacheKey;
              setAiTitle(parsed.title || null);
              setAiSummary(parsed.summary || null);
              setInstructions(parsed.instructions);
              setIsFallback(Boolean(parsed.isFallback));
              setAiError(parsed.error || null);
              setProfileDirty(false);
              return;
            }
          }
        } catch {
          // ignore
        }
      }

      lastFetchedKeyRef.current = cacheKey;
      setLoadingAi(true);
      setAiError(null);
      setProfileDirty(false);

      try {
        const response = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gempa: currentGempa,
            gps: {
              lat: currentCoords.lat,
              lon: currentCoords.lon,
              areaName: currentArea || undefined,
              distanceKm: currentThreat.distanceKm,
              directionFromEpicenter: currentThreat.directionFromEpicenter,
              threatLevel: currentThreat.level,
              hasTsunamiRisk: currentThreat.hasTsunamiRisk,
            },
            profile: currentProfile,
          }),
        });

        const data: AIResponse = await response.json();
        if (Array.isArray(data.instructions) && data.instructions.length > 0) {
          setAiTitle(data.title || null);
          setAiSummary(data.summary || null);
          setInstructions(data.instructions);
          setIsFallback(Boolean(data.isFallback));
          setAiError(data.isFallback && data.error ? data.error : null);

          if (!data.isFallback) {
            try {
              sessionStorage.setItem(`safesteps_ai_v2_${cacheKey}`, JSON.stringify(data));
            } catch {
              // ignore
            }
          }
        } else {
          throw new Error(data.error || "Respons AI kosong");
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : "Gagal menghubungi AI";
        setAiError(msg);
        setIsFallback(true);
        const fallback = buildOfflineGuide({
          profile: currentProfile,
          threat: currentThreat,
          feelingQuakeNow: currentThreat.level === "BAHAYA",
        });
        setAiTitle(fallback.title);
        setAiSummary(fallback.summary);
        setInstructions(fallback.instructions);
      } finally {
        setLoadingAi(false);
      }
    },
    []
  );

  // Register Service Worker + listen to online/offline + PWA install prompt + restore local cache
  useEffect(() => {
    setIsOffline(!navigator.onLine);

    const handleOnline = () => {
      setIsOffline(false);
      setFeelingQuakeNow(false);
      fetchGempa();
    };
    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => setSwReady(true))
        .catch(() => setSwReady(false));
    }

    // Restore local offline snapshots immediately
    try {
      const savedBag = localStorage.getItem("safesteps_bag_checklist");
      if (savedBag) setBagChecked(JSON.parse(savedBag));
      const savedProfile = localStorage.getItem("safesteps_quick_profile");
      if (savedProfile) setQuickProfile(JSON.parse(savedProfile));
      const savedArea = localStorage.getItem("safesteps_last_area");
      if (savedArea) setAreaName(savedArea);
      if (!navigator.onLine) {
        const savedCoords = localStorage.getItem("safesteps_last_coords");
        if (savedCoords) setCoords(JSON.parse(savedCoords));
      }
    } catch {
      // ignore
    }

    requestGps();
    fetchGempa();

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((perm) => {
          perm.onchange = () => {
            if (perm.state === "granted") requestGps();
          };
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, [requestGps, fetchGempa]);

  // Zero-input automation when online + GPS + BMKG are ready
  useEffect(() => {
    if (!isOffline && gpsStatus === "granted" && coords && gempa && threat && !profileDirty) {
      generateAiPlan(gempa, coords, threat, quickProfile, areaName);
    }
  }, [
    isOffline,
    gpsStatus,
    coords,
    gempa,
    threat,
    quickProfile,
    areaName,
    profileDirty,
    generateAiPlan,
  ]);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const updateQuickProfile = (updater: (prev: QuickProfile) => QuickProfile) => {
    setQuickProfile((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem("safesteps_quick_profile", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (!isOffline) {
      setProfileDirty(true);
    }
  };

  const toggleBagItem = (item: string) => {
    setBagChecked((prev) => {
      const next = { ...prev, [item]: !prev[item] };
      try {
        localStorage.setItem("safesteps_bag_checklist", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeTitle =
    isOffline || feelingQuakeNow
      ? offlineGuide.title
      : aiTitle ||
        (threat?.level === "AMAN"
          ? "Analisis Keamanan Lokasi"
          : "Instruksi Evakuasi Otomatis");

  const activeSummary =
    isOffline || feelingQuakeNow
      ? offlineGuide.summary
      : aiSummary ||
        threat?.summary ||
        "Analisis otomatis dari posisi GPS Anda & gempa terbaru BMKG";

  const activeInstructions =
    isOffline || feelingQuakeNow ? offlineGuide.instructions : instructions;

  const handleCopy = async () => {
    if (activeInstructions.length === 0) return;
    const text = activeInstructions.map((item, i) => `${i + 1}. ${item}`).join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const completedBagCount = EMERGENCY_BAG_ITEMS.filter((i) => bagChecked[i]).length;
  const showDashboard = gpsStatus === "granted" || (isOffline && offlineBypassGps);

  const threatStyles =
    feelingQuakeNow || threat?.level === "BAHAYA"
      ? {
          card: "border-destructive bg-destructive/5",
          badge: "destructive" as const,
          icon: <AlertTriangle className="h-5 w-5 text-destructive" />,
        }
      : threat?.level === "WASPADA" || isOffline
        ? {
            card: "border-amber-500/60 bg-amber-500/5",
            badge: "secondary" as const,
            icon: <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />,
          }
        : {
            card: "border-emerald-500/50 bg-emerald-500/5",
            badge: "outline" as const,
            icon: <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />,
          };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-6 flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                SafeSteps AI
              </h1>
              {isOffline ? (
                <Badge variant="destructive" className="gap-1">
                  <WifiOff className="h-3 w-3" />
                  Mode Offline
                </Badge>
              ) : (
                <Badge variant="secondary">
                  {swReady ? "Siap Offline (PWA)" : "Auto GPS • BMKG"}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Deteksi bahaya gempa otomatis berbasis GPS yang tetap bisa dibuka tanpa sinyal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {installPrompt && (
              <Button variant="default" size="sm" onClick={handleInstallPwa} className="h-8 text-xs">
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Install Aplikasi (Offline)
              </Button>
            )}
            {EMERGENCY_NUMBERS.map((em) => (
              <a
                key={em.number}
                href={`tel:${em.number}`}
                className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent"
              >
                <PhoneCall className="h-3.5 w-3.5 text-destructive" />
                <span>{em.label}:</span>
                <span className="font-bold">{em.number}</span>
              </a>
            ))}
          </div>
        </header>

        {/* Offline Status Notice */}
        {isOffline && (
          <Alert variant="destructive" className="mb-6">
            <WifiOff className="h-4 w-4" />
            <AlertTitle>Mode Tanpa Sinyal (Offline) Aktif</AlertTitle>
            <AlertDescription className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs">
              <span>
                Aplikasi berjalan dari penyimpanan lokal HP/browser. GPS satelit, Panduan Darurat
                BNPB, Checklist Tas Siaga, dan Peluit SOS tetap aktif tanpa internet.
              </span>
              <Button
                size="sm"
                variant={feelingQuakeNow ? "outline" : "destructive"}
                onClick={() => {
                  setFeelingQuakeNow((v) => !v);
                  setOfflineBypassGps(true);
                }}
                className="shrink-0"
              >
                <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
                {feelingQuakeNow
                  ? "Matikan Mode Guncangan"
                  : "Guncangan Terasa Sekarang!"}
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* URGENT GPS GATE */}
        {!showDashboard ? (
          <Card className="mx-auto max-w-xl border-destructive/60 shadow-sm">
            <CardHeader className="pb-3 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                {gpsStatus === "requesting" ? (
                  <Loader2 className="h-7 w-7 animate-spin text-destructive" />
                ) : (
                  <Navigation className="h-7 w-7 text-destructive" />
                )}
              </div>
              <CardTitle className="text-xl">
                {gpsStatus === "requesting"
                  ? "Mengaktifkan GPS Darurat..."
                  : "GPS Wajib Aktif untuk Keselamatan Anda"}
              </CardTitle>
              <CardDescription className="text-sm">
                Saat gempa terjadi Anda tidak sempat mengetik lokasi. GPS satelit tetap dapat
                bekerja tanpa internet untuk menghitung jarak pusat gempa &amp; potensi tsunami.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {gpsErrorMsg && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Akses Lokasi Diperlukan</AlertTitle>
                  <AlertDescription className="text-xs leading-relaxed">
                    {gpsErrorMsg}
                  </AlertDescription>
                </Alert>
              )}

              {gpsStatus === "denied" && (
                <div className="space-y-1.5 rounded-lg border bg-muted/50 p-3.5 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">
                    Cara mengaktifkan ulang GPS di browser:
                  </p>
                  <p>1. Klik ikon gembok / lokasi di sebelah kiri alamat website.</p>
                  <p>
                    2. Ubah izin <strong>Location / Lokasi</strong> menjadi{" "}
                    <strong>Allow / Izinkan</strong>.
                  </p>
                  <p>3. Halaman akan terbuka otomatis atau klik tombol di bawah.</p>
                </div>
              )}

              <Button
                onClick={requestGps}
                disabled={gpsStatus === "requesting"}
                size="lg"
                className="w-full"
              >
                {gpsStatus === "requesting" ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Meminta Izin &amp; Sinyal GPS...
                  </>
                ) : (
                  <>
                    <Crosshair className="mr-2 h-4 w-4" />
                    Aktifkan GPS Sekarang
                  </>
                )}
              </Button>

              {isOffline && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setOfflineBypassGps(true);
                    setFeelingQuakeNow(true);
                  }}
                  className="w-full"
                >
                  <WifiOff className="mr-2 h-4 w-4" />
                  Buka Panduan Darurat Offline Sekarang
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* Instant Auto Threat Detection Banner */}
            {(threat || isOffline) && (
              <Card className={`border-2 ${threatStyles.card}`}>
                <CardContent className="p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {threatStyles.icon}
                        <Badge
                          variant={threatStyles.badge}
                          className="text-xs font-bold uppercase tracking-wide"
                        >
                          {feelingQuakeNow
                            ? "DARURAT GUNCANGAN — MODE OFFLINE"
                            : threat?.headline || "MODE SIAGA OFFLINE"}
                        </Badge>
                        {threat && (
                          <Badge variant="outline" className="text-xs">
                            <Compass className="mr-1 h-3 w-3" />
                            {threat.distanceKm} km ({threat.directionFromEpicenter})
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-medium leading-relaxed">
                        {activeSummary}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {coords && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-primary" />
                            {areaName || `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`}
                          </span>
                        )}
                        {accuracyMeters !== null && (
                          <span>Akurasi GPS ±{accuracyMeters} m</span>
                        )}
                        {gempaFromCache && lastSyncedAt && (
                          <span>Data BMKG tersimpan: {lastSyncedAt}</span>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        requestGps();
                        fetchGempa();
                      }}
                      disabled={fetchingGempa}
                      className="shrink-0"
                    >
                      <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${fetchingGempa ? "animate-spin" : ""}`}
                      />
                      Perbarui GPS &amp; BMKG
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Primary Column (7 cols): AI / Offline Guide + 1-Tap Context + Checklist */}
              <div className="space-y-6 lg:col-span-7">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <Sparkles className="h-4 w-4 text-primary" />
                          {activeTitle}
                        </CardTitle>
                        <CardDescription>{activeSummary}</CardDescription>
                      </div>
                      {activeInstructions.length > 0 && (
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              isOffline || feelingQuakeNow || isFallback
                                ? "outline"
                                : "secondary"
                            }
                          >
                            {isOffline || feelingQuakeNow
                              ? "Protokol BNPB Offline"
                              : isFallback
                                ? "Mode Darurat"
                                : "Gemini 2.5 Flash"}
                          </Badge>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopy}
                            className="h-7 px-2 text-xs"
                          >
                            {copied ? (
                              <>
                                <Check className="mr-1 h-3 w-3" />
                                Disalin
                              </>
                            ) : (
                              <>
                                <Copy className="mr-1 h-3 w-3" />
                                Salin
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {!isOffline && aiError && isFallback && (
                      <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Menampilkan Panduan Darurat Cadangan</AlertTitle>
                        <AlertDescription className="text-xs">{aiError}</AlertDescription>
                      </Alert>
                    )}

                    {!isOffline && !feelingQuakeNow && (loadingAi || fetchingGempa) ? (
                      <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-muted-foreground">
                        <Loader2 className="mb-3 h-6 w-6 animate-spin text-primary" />
                        Menganalisis jarak GPS &amp; menyusun langkah keselamatan...
                      </div>
                    ) : activeInstructions.length > 0 ? (
                      <div className="space-y-3">
                        {activeInstructions.map((step, index) => (
                          <div
                            key={index}
                            className="flex items-start gap-3 rounded-lg border bg-card p-3.5 shadow-xs"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                              {index + 1}
                            </span>
                            <p className="text-sm font-medium leading-relaxed">{step}</p>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Optional 1-Tap Context Refinement (Zero Typing, Instant Offline) */}
                    <div className="space-y-3 rounded-lg border bg-muted/40 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">
                          Sesuaikan Cepat (1 Ketuk{isOffline ? " — Otomatis Offline" : ""})
                        </span>
                        {!isOffline && profileDirty && gempa && coords && threat && (
                          <Button
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                            disabled={loadingAi}
                            onClick={() =>
                              generateAiPlan(
                                gempa,
                                coords,
                                threat,
                                quickProfile,
                                areaName,
                                true
                              )
                            }
                          >
                            <Sparkles className="mr-1 h-3 w-3" />
                            Perbarui Panduan
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {BUILDING_CHIPS.map((chip) => {
                          const active = quickProfile.house_type === chip;
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() =>
                                updateQuickProfile((p) => ({
                                  ...p,
                                  house_type: active ? undefined : chip,
                                }))
                              }
                              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-background hover:bg-secondary"
                              }`}
                            >
                              {chip}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            updateQuickProfile((p) => ({
                              ...p,
                              has_elderly: !p.has_elderly,
                            }))
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                            quickProfile.has_elderly
                              ? "border-primary bg-primary text-primary-foreground"
                              : "bg-background hover:bg-secondary"
                          }`}
                        >
                          <Users className="h-3 w-3" />
                          Ada Lansia
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateQuickProfile((p) => ({
                              ...p,
                              has_infant: !p.has_infant,
                            }))
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                            quickProfile.has_infant
                              ? "border-primary bg-primary text-primary-foreground"
                              : "bg-background hover:bg-secondary"
                          }`}
                        >
                          <Baby className="h-3 w-3" />
                          Ada Bayi/Balita
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Interactive Emergency Bag Checklist */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">Checklist Tas Siaga Bencana</CardTitle>
                      <Badge variant="outline">
                        {completedBagCount}/{EMERGENCY_BAG_ITEMS.length} Siap
                      </Badge>
                    </div>
                    <CardDescription>
                      Tersimpan otomatis di perangkat Anda &amp; dapat diakses tanpa sinyal.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {EMERGENCY_BAG_ITEMS.map((item) => {
                      const checked = Boolean(bagChecked[item]);
                      return (
                        <div key={item} className="flex items-center space-x-2.5">
                          <Checkbox
                            id={item}
                            checked={checked}
                            onCheckedChange={() => toggleBagItem(item)}
                          />
                          <Label
                            htmlFor={item}
                            className={`cursor-pointer text-sm font-normal ${
                              checked ? "text-muted-foreground line-through" : ""
                            }`}
                          >
                            {item}
                          </Label>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              </div>

              {/* Secondary Column (5 cols): Offline SOS Tool + BMKG Details + GPS Status */}
              <div className="space-y-6 lg:col-span-5">
                {/* 100% Offline Survival Tool: SOS Whistle */}
                <Card className={sosActive ? "border-destructive bg-destructive/5" : ""}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2 text-base">
                        {sosActive ? (
                          <Volume2 className="h-4 w-4 text-destructive animate-pulse" />
                        ) : (
                          <VolumeX className="h-4 w-4 text-primary" />
                        )}
                        Peluit Darurat SOS (Offline)
                      </CardTitle>
                      <Badge variant={sosActive ? "destructive" : "outline"}>
                        {sosActive ? "Menyala" : "Tanpa Sinyal"}
                      </Badge>
                    </div>
                    <CardDescription>
                      Memancarkan sinyal suara SOS 3000 Hz untuk menarik perhatian tim penyelamat
                      saat terjebak tanpa sinyal.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant={sosActive ? "destructive" : "outline"}
                      onClick={toggleSosWhistle}
                      className="w-full"
                    >
                      {sosActive ? (
                        <>
                          <VolumeX className="mr-2 h-4 w-4" />
                          Matikan Peluit SOS
                        </>
                      ) : (
                        <>
                          <Volume2 className="mr-2 h-4 w-4" />
                          Nyalakan Peluit SOS Darurat
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>

                {/* Live / Cached BMKG Details */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Activity className="h-4 w-4 text-primary" />
                        Detail Gempa BMKG
                      </CardTitle>
                      <div className="flex items-center gap-1.5">
                        {gempaFromCache && (
                          <Badge variant="outline" className="text-[10px]">
                            Tersimpan
                          </Badge>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={fetchGempa}
                          disabled={fetchingGempa}
                          title="Muat ulang BMKG"
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${fetchingGempa ? "animate-spin" : ""}`}
                          />
                        </Button>
                      </div>
                    </div>
                    <CardDescription>
                      {gempaFromCache
                        ? `Data terakhir tersimpan${lastSyncedAt ? ` pukul ${lastSyncedAt}` : ""}`
                        : "Pembaruan otomatis dari TEWS BMKG"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {fetchingGempa ? (
                      <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Memuat data gempa...
                      </div>
                    ) : gempaError ? (
                      <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Offline — Belum Ada Data Tersimpan</AlertTitle>
                        <AlertDescription className="flex flex-col gap-2 text-xs">
                          <span>{gempaError}</span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={fetchGempa}
                            className="w-fit"
                          >
                            Coba Lagi
                          </Button>
                        </AlertDescription>
                      </Alert>
                    ) : gempa ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Badge
                            variant={parseFloat(gempa.Magnitude) >= 5.0 ? "destructive" : "default"}
                            className="px-2.5 py-0.5 text-sm"
                          >
                            M {gempa.Magnitude}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {gempa.Tanggal} • {gempa.Jam}
                          </span>
                        </div>
                        <p className="text-sm font-medium leading-snug">{gempa.Wilayah}</p>
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-3 text-xs">
                          <div>
                            <span className="block text-muted-foreground">Kedalaman</span>
                            <span className="font-medium">{gempa.Kedalaman}</span>
                          </div>
                          <div>
                            <span className="block text-muted-foreground">Koordinat Pusat</span>
                            <span className="font-medium">{gempa.Coordinates}</span>
                          </div>
                          <div className="col-span-2 border-t pt-1.5">
                            <span className="block text-muted-foreground">Potensi</span>
                            <span className="font-medium">{gempa.Potensi}</span>
                          </div>
                          {gempa.Dirasakan && (
                            <div className="col-span-2 border-t pt-1.5">
                              <span className="block text-muted-foreground">Dirasakan (MMI)</span>
                              <span className="font-medium">{gempa.Dirasakan}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                {/* GPS & Offline Readiness Status */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Crosshair className="h-4 w-4 text-primary" />
                      Status GPS &amp; Offline
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">GPS Satelit</span>
                      <Badge
                        variant="outline"
                        className={
                          gpsStatus === "granted"
                            ? "border-emerald-500/40 text-emerald-600"
                            : "border-amber-500/40 text-amber-600"
                        }
                      >
                        {gpsStatus === "granted" ? "Aktif" : "Terakhir Tersimpan"}
                      </Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Cache Offline (PWA)</span>
                      <Badge
                        variant="outline"
                        className={
                          swReady
                            ? "border-emerald-500/40 text-emerald-600"
                            : "text-muted-foreground"
                        }
                      >
                        {swReady ? "Siap Tanpa Sinyal" : "Memuat..."}
                      </Badge>
                    </div>
                    {areaName && (
                      <div className="flex justify-between gap-2">
                        <span className="text-muted-foreground">Wilayah</span>
                        <span className="text-right font-medium">{areaName}</span>
                      </div>
                    )}
                    {coords && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Koordinat</span>
                        <span className="font-mono font-medium">
                          {coords.lat.toFixed(4)}, {coords.lon.toFixed(4)}
                        </span>
                      </div>
                    )}
                    {threat && (
                      <div className="flex justify-between border-t pt-2">
                        <span className="text-muted-foreground">Jarak ke Pusat Gempa</span>
                        <span className="font-bold">
                          {threat.distanceKm} km ({threat.directionFromEpicenter})
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
