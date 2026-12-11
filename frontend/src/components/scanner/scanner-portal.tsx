"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Camera,
  CameraOff,
  Check,
  CircleAlert,
  Search,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { platformFetch } from "@/src/lib/platform-api";

const loginSchema = z.object({
  eventSlug: z.string().trim().min(1, "Enter the event link name"),
  username: z.string().trim().min(1, "Enter your scanner username"),
  password: z.string().min(1, "Enter the event password"),
});
type LoginValues = z.infer<typeof loginSchema>;
export type ScannerAttendee = {
  id: string;
  studentName: string;
  usn: string;
  checkedInAt?: string;
};
export type ScannerSnapshot = {
  eventTitle: string;
  checkedIn: number;
  total: number;
  attendees: ScannerAttendee[];
};
type CheckInResult = {
  status: "CHECKED_IN" | "ALREADY_CHECKED_IN";
  studentName: string;
  usn: string;
  checkedInAt: string;
  checkedInBy: string;
  points: number;
};
type Feedback = {
  kind: "success" | "duplicate" | "invalid";
  title: string;
  detail: string;
};

const fieldClass =
  "mt-2 h-12 w-full rounded-md border border-[var(--border)] bg-[var(--surface-panel)] px-3 text-base text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)] focus-visible:ring-2 focus-visible:ring-[var(--foreground)]";

/** Event-scoped volunteer sign-in and attendance workspace. */
export function ScannerPortal({
  initialSnapshot,
}: {
  initialSnapshot: ScannerSnapshot | null;
}) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [signedIn, setSignedIn] = useState(Boolean(initialSnapshot));
  const [loginBusy, setLoginBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [presence, setPresence] = useState<"all" | "present" | "absent">("all");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pendingId, setPendingId] = useState("");
  const [scanPending, setScanPending] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanLock = useRef(false);
  const lastCode = useRef("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const refresh = useCallback(
    async (search = query, filter = presence) => {
      const data = await platformFetch<ScannerSnapshot>("scanner-status", {
        query: search || undefined,
        presence: filter,
      });
      setSnapshot(data);
      setNotice("");
    },
    [query, presence],
  );

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    const poll = async () => {
      try {
        const data = await platformFetch<ScannerSnapshot>("scanner-status", {
          query: query || undefined,
          presence,
        });
        if (live) {
          setSnapshot(data);
          setNotice("");
        }
      } catch {
        if (live)
          setNotice(
            "Live attendance could not refresh. Check your connection.",
          );
      }
    };
    const timer = window.setInterval(poll, 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [signedIn, query, presence]);

  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setTimeout(() => {
      void platformFetch<ScannerSnapshot>("scanner-status", {
        query: query || undefined,
        presence,
      })
        .then((data) => {
          setSnapshot(data);
          setNotice("");
        })
        .catch(() =>
          setNotice(
            "That attendee search could not be loaded. Check your connection.",
          ),
        );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [signedIn, query, presence]);

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    },
    [],
  );
  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }

  async function signIn(values: LoginValues) {
    setLoginBusy(true);
    setNotice("");
    try {
      await platformFetch("scanner-login", values);
      setSignedIn(true);
      const data = await platformFetch<ScannerSnapshot>("scanner-status", {
        presence: "all",
      });
      setSnapshot(data);
    } catch {
      setNotice(
        "Those event scanner details could not be verified. Check them and try again.",
      );
    } finally {
      setLoginBusy(false);
    }
  }

  const checkIn = useCallback(
    async (input: { registrationId?: string; ticketCode?: string }) => {
      if (scanLock.current) return;
      scanLock.current = true;
      setScanPending(true);
      try {
        const result = await platformFetch<CheckInResult>(
          "scanner-check-in",
          input,
        );
        if (result.status === "CHECKED_IN") {
          setFeedback({
            kind: "success",
            title: "Checked in",
            detail: `${result.studentName} · ${result.usn}`,
          });
          if (soundOn) playTone(true);
        } else {
          setFeedback({
            kind: "duplicate",
            title: "Already checked in",
            detail: `${result.studentName} · ${result.usn} · ${formatTime(result.checkedInAt)} by ${result.checkedInBy}`,
          });
          if (soundOn) playTone(false);
        }
        await refresh();
      } catch (error) {
        const detail =
          error instanceof Error
            ? error.message
            : "This pass could not be checked in.";
        setFeedback({ kind: "invalid", title: "Could not check in", detail });
        if (soundOn) playTone(false);
      } finally {
        setScanPending(false);
        window.setTimeout(() => {
          scanLock.current = false;
        }, 900);
      }
    },
    [refresh, soundOn],
  );

  async function startCamera() {
    if (cameraOn || cameraStarting) return;
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is unavailable in this browser. Search by name or USN instead.",
      );
      return;
    }
    setCameraStarting(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      void scanLoop(stream);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraError(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Camera permission was blocked. Allow camera access in your browser settings, or search manually."
          : "The camera could not start. Search by name or USN instead.",
      );
    } finally {
      setCameraStarting(false);
    }
  }

  async function scanLoop(stream: MediaStream) {
    const video = videoRef.current;
    if (!video) return;
    const detectorConstructor = (
      window as Window & {
        BarcodeDetector?: new (options?: { formats?: string[] }) => {
          detect: (
            source: CanvasImageSource,
          ) => Promise<Array<{ rawValue: string }>>;
        };
      }
    ).BarcodeDetector;
    const detector = detectorConstructor
      ? new detectorConstructor({ formats: ["qr_code"] })
      : null;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    while (streamRef.current === stream && stream.active) {
      if (
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        !scanLock.current
      ) {
        try {
          let code = "";
          if (detector)
            code = (await detector.detect(video))[0]?.rawValue ?? "";
          else if (context) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            );
            const jsqr = (await import("jsqr")).default;
            code =
              jsqr(pixels.data, pixels.width, pixels.height, {
                inversionAttempts: "dontInvert",
              })?.data ?? "";
          }
          if (code && code !== lastCode.current) {
            lastCode.current = code;
            void checkIn({ ticketCode: extractTicketCode(code) });
            window.setTimeout(() => {
              if (lastCode.current === code) lastCode.current = "";
            }, 1800);
          }
        } catch {
          /* A frame may be unreadable while the camera adjusts focus. */
        }
      }
      await new Promise((resolve) => window.setTimeout(resolve, 140));
    }
  }

  if (!signedIn)
    return (
      <main className="mx-auto grid min-h-[82vh] max-w-5xl content-center gap-10 px-5 py-10 sm:px-8 md:grid-cols-[1fr_380px]">
        <section className="self-center">
          <h1 className="max-w-lg font-display text-5xl leading-[1.02] sm:text-6xl">
            Event check-in
          </h1>
          <p className="mt-5 max-w-md leading-7 text-[var(--muted-foreground)]">
            Sign in with the event details provided by your organizer. Your
            access is limited to that event’s attendee check-in.
          </p>
        </section>
        <form
          onSubmit={handleSubmit(signIn)}
          className="h-fit border-t-2 border-[var(--foreground)] bg-[var(--surface-panel)] p-6 sm:p-7"
        >
          <h2 className="font-display text-3xl">Volunteer sign in</h2>
          <label className="mt-6 block text-sm" htmlFor="event-slug">
            Event link name
          </label>
          <Input
            id="event-slug"
            autoCapitalize="none"
            autoComplete="off"
            placeholder="e.g. tech-summit-2026"
            {...register("eventSlug")}
            className={fieldClass}
          />
          {errors.eventSlug && (
            <p className="mt-1 text-sm text-[var(--feedback-error)]">
              {errors.eventSlug.message}
            </p>
          )}
          <label className="mt-4 block text-sm" htmlFor="scanner-user">
            Scanner username
          </label>
          <Input
            id="scanner-user"
            autoCapitalize="none"
            autoComplete="username"
            {...register("username")}
            className={fieldClass}
          />
          {errors.username && (
            <p className="mt-1 text-sm text-[var(--feedback-error)]">
              {errors.username.message}
            </p>
          )}
          <label className="mt-4 block text-sm" htmlFor="scanner-password">
            Event password
          </label>
          <Input
            id="scanner-password"
            type="password"
            autoComplete="current-password"
            {...register("password")}
            className={fieldClass}
          />
          {errors.password && (
            <p className="mt-1 text-sm text-[var(--feedback-error)]">
              {errors.password.message}
            </p>
          )}
          {notice && (
            <p
              role="alert"
              className="mt-4 text-sm text-[var(--feedback-error)]"
            >
              {notice}
            </p>
          )}
          <Button
            type="submit"
            isLoading={loginBusy}
            size="hero"
            className="mt-6 w-full"
          >
            Open event scanner
          </Button>
        </form>
      </main>
    );

  const count = snapshot?.checkedIn ?? 0;
  const total = snapshot?.total ?? 0;
  const percent = total ? Math.round((count / total) * 100) : 0;
  return (
    <main className="dark min-h-screen bg-[var(--background)] text-[var(--foreground)] transition-colors duration-[var(--motion-state)] motion-reduce:transition-none">
      <div className="mx-auto min-h-screen max-w-5xl px-4 py-5 pb-[env(safe-area-inset-bottom)] sm:px-7 sm:py-8">
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <p className="font-sans-editorial text-xs text-[var(--muted-foreground)]">
              VOLUNTEER CHECK-IN
            </p>
            <h1 className="mt-1 font-display text-3xl leading-tight sm:text-4xl">
              {snapshot?.eventTitle ?? "Event scanner"}
            </h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Only this event’s attendee list is available.
            </p>
          </div>
          <Button
            variant="outline"
            size="icon-lg"
            aria-label={
              soundOn ? "Mute feedback sounds" : "Enable feedback sounds"
            }
            onClick={() => setSoundOn((value) => !value)}
          >
            {soundOn ? <Volume2 /> : <VolumeX />}
          </Button>
        </header>
        <section
          aria-label="Attendance progress"
          className="mt-5 flex items-end justify-between gap-4"
        >
          <div>
            <p className="text-sm text-[var(--muted-foreground)]">Checked in</p>
            <p className="font-display text-5xl tabular-nums" aria-live="polite">
              {count}
              <span className="ml-2 text-2xl text-[var(--muted-foreground)]">
                / {total}
              </span>
            </p>
          </div>
          <p className="pb-1 text-2xl tabular-nums">{percent}%</p>
        </section>
        <div
          className="mt-3 h-2 overflow-hidden rounded-sm bg-[var(--surface-panel)]"
          role="progressbar"
          aria-label="Attendee check-in progress"
          aria-valuenow={count}
          aria-valuemin={0}
          aria-valuemax={total}
        >
          <div
            className="h-full bg-[var(--feedback-success)] transition-[width] duration-[var(--motion-panel)] ease-linear motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
        <section className="mt-5 grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
          <div className="overflow-hidden border border-[var(--border)] bg-[var(--surface-panel)]">
            <div className="relative aspect-[4/3] max-h-[390px] bg-[var(--surface-subtle)]">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`size-full object-cover ${cameraOn ? "" : "hidden"}`}
                aria-label="Live ticket camera"
              />
              {!cameraOn && (
                <div
                  className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center"
                  aria-live="polite"
                >
                  <Camera
                    className={`size-8 ${cameraError ? "text-[var(--feedback-warning)]" : "text-[var(--muted-foreground)]"}`}
                  />
                  <p className="mt-3 max-w-sm text-sm leading-6">
                    {cameraStarting
                      ? "Waiting for camera permission…"
                      : cameraError || "Use the rear camera to scan an attendee pass."}
                  </p>
                  {cameraError && (
                    <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                      Manual search is ready below.
                    </p>
                  )}
                </div>
              )}
              {cameraOn && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[16%] border-2 border-[var(--marker)] shadow-[0_0_0_999px_rgb(0_0_0_/_0.18)]"
                />
              )}
              {cameraOn && scanPending && (
                <p
                  role="status"
                  className="absolute inset-x-0 bottom-3 mx-auto w-fit border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]"
                >
                  Checking pass…
                </p>
              )}
            </div>
            <div className="flex gap-2 p-3">
              {cameraOn ? (
                <Button
                  variant="outline"
                  className="h-12 flex-1"
                  onClick={stopCamera}
                >
                  <CameraOff /> Stop camera
                </Button>
              ) : (
                <Button
                  className="h-12 flex-1"
                  onClick={startCamera}
                  isLoading={cameraStarting}
                  disabled={cameraStarting}
                >
                  <Camera /> {cameraStarting ? "Requesting access" : cameraError ? "Try camera again" : "Start camera"}
                </Button>
              )}
              <p className="self-center px-1 text-xs text-[var(--muted-foreground)]">
                Keep the QR in frame
              </p>
            </div>
          </div>
          <div className="flex flex-col border-t-2 border-[var(--foreground)] pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl">Find an attendee</h2>
              <span
                className="font-sans-editorial text-xs text-[var(--muted-foreground)]"
                aria-live="polite"
              >
                {snapshot?.attendees.length ?? 0} shown
              </span>
            </div>
            <label className="sr-only" htmlFor="attendee-search">
              Search by name or USN
            </label>
            <div className="relative mt-3">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <Input
                id="attendee-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name or USN"
                className={`${fieldClass} mt-0 pl-10`}
                autoComplete="off"
              />
            </div>
            <div
              className="mt-3 flex gap-2"
              role="group"
              aria-label="Filter attendees by check-in status"
            >
              {(["all", "present", "absent"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={presence === filter}
                  onClick={() => setPresence(filter)}
                  className={`min-h-10 flex-1 border px-2 text-sm capitalize focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--foreground)] ${presence === filter ? "border-[var(--foreground)] bg-primary text-primary-foreground" : "border-[var(--border)] text-[var(--muted-foreground)]"}`}
                >
                  {filter}
                </button>
              ))}
            </div>
            {notice && (
              <p
                role="status"
                className="mt-3 text-sm text-[var(--feedback-warning)]"
              >
                {notice}
              </p>
            )}
            <ul
              className="mt-3 max-h-[360px] flex-1 divide-y divide-[var(--border)] overflow-y-auto border-y border-[var(--border)]"
              aria-label="Matching attendees"
            >
              {snapshot?.attendees.map((attendee) => (
                <li
                  key={attendee.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{attendee.studentName}</p>
                    <p className="mt-0.5 font-sans-editorial text-xs text-[var(--muted-foreground)]">
                      {attendee.usn}
                      {attendee.checkedInAt
                        ? ` · Present ${formatTime(attendee.checkedInAt)}`
                        : " · Not checked in"}
                    </p>
                  </div>
                  {attendee.checkedInAt ? (
                    <span className="shrink-0 text-xs text-[var(--feedback-success)]">
                      Present
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      isLoading={pendingId === attendee.id}
                      className="min-h-10 shrink-0"
                      onClick={async () => {
                        setPendingId(attendee.id);
                        await checkIn({ registrationId: attendee.id });
                        setPendingId("");
                      }}
                    >
                      Check in
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />
        <p className="mt-4 text-center text-xs text-[var(--muted-foreground)]">
          Camera scanning needs browser permission. Search remains available if
          camera access is off.
        </p>
      </div>
    </main>
  );
}

function FeedbackBanner({
  feedback,
  onDismiss,
}: {
  feedback: Feedback | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timer);
  }, [feedback, onDismiss]);
  if (!feedback) return null;
  const success = feedback.kind === "success";
  const duplicate = feedback.kind === "duplicate";
  return (
    <div
      role="status"
      aria-live="assertive"
      className={`fixed inset-x-3 bottom-3 z-20 flex items-start gap-3 border p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg sm:inset-x-auto sm:bottom-6 sm:right-6 sm:max-w-md ${success ? "border-[var(--feedback-success)] bg-[var(--surface-accent)] text-[var(--foreground)]" : duplicate ? "border-[var(--feedback-warning)] bg-[var(--surface-accent)] text-[var(--foreground)]" : "border-[var(--feedback-error)] bg-[var(--surface-accent)] text-[var(--foreground)]"}`}
    >
      <span className="mt-0.5">
        {success ? (
          <Check aria-hidden="true" />
        ) : (
          <CircleAlert aria-hidden="true" />
        )}
      </span>
      <div>
        <p className="font-semibold">{feedback.title}</p>
        <p className="mt-1 text-sm">{feedback.detail}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss check-in message"
        className="ml-auto min-h-8 min-w-8 text-lg focus-visible:outline-2"
      >
        ×
      </button>
    </div>
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
}
function extractTicketCode(raw: string) {
  try {
    const parsed = new URL(raw);
    return (
      parsed.searchParams.get("ticket") ??
      parsed.searchParams.get("code") ??
      parsed.pathname.split("/").filter(Boolean).at(-1) ??
      raw
    );
  } catch {
    return raw.trim();
  }
}
function playTone(success: boolean) {
  try {
    const AudioContextConstructor = window.AudioContext;
    const audio = new AudioContextConstructor();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = success ? 880 : 220;
    gain.gain.value = 0.08;
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + (success ? 0.12 : 0.24));
    oscillator.onended = () => void audio.close();
  } catch {
    /* Audio is optional and may be disabled by the browser. */
  }
}
