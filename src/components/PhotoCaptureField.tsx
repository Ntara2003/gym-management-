"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, Upload } from "lucide-react";

export function PhotoCaptureField({
  existingPhotoUrl,
  onPhotoSelected,
}: {
  existingPhotoUrl?: string | null;
  onPhotoSelected: (dataUrl: string | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(existingPhotoUrl ?? null);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera unavailable in this browser. Use Upload photo instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError("Could not access camera. Check browser permissions or upload a photo.");
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const size = Math.min(video.videoWidth || 600, video.videoHeight || 600);
    canvas.width = 600;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sx = Math.max(0, ((video.videoWidth || 600) - size) / 2);
    const sy = Math.max(0, ((video.videoHeight || 600) - size) / 2);
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 600, 600);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setPreviewUrl(dataUrl);
    onPhotoSelected(dataUrl);
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Only JPEG, PNG, or WebP files are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("File must be 5 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPreviewUrl(reader.result);
        onPhotoSelected(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setError(null);
    setPreviewUrl(existingPhotoUrl ?? null);
    onPhotoSelected(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    startCamera();
  };

  return (
    <div className="space-y-3 rounded-xl border border-[#27272a] bg-[#09090b]/70 p-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
        Member Profile Photo (POPIA Consent Required)
      </div>

      {cameraActive ? (
        <div className="space-y-3">
          <div className="relative mx-auto h-64 w-64 overflow-hidden rounded-2xl border border-[#27272a] bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {/* Face centering guide overlay */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-48 w-36 rounded-full border-2 border-dashed border-[#ef4444]/90" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={captureFrame}
              className="btn-brand-gradient rounded-lg px-4 py-2 text-xs font-bold uppercase text-white"
            >
              Snap Photo
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-lg border border-[#27272a] px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white"
            >
              Cancel Camera
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Member preview"
              className="h-28 w-28 shrink-0 rounded-2xl object-cover border border-[#27272a]"
            />
          ) : (
            <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border border-dashed border-[#27272a] bg-[#111113] text-xs text-zinc-400 text-center px-2">
              No photo selected
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#111113] px-3 py-2 text-xs font-semibold text-white hover:border-[#ef4444]"
            >
              <Camera className="h-4 w-4 text-[#ef4444]" />
              <span>Take photo</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#111113] px-3 py-2 text-xs font-semibold text-white hover:border-[#ef4444]"
            >
              <Upload className="h-4 w-4 text-[#ef4444]" />
              <span>Upload photo</span>
            </button>

            {previewUrl && (
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#111113] px-3 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Retake</span>
              </button>
            )}
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <canvas ref={canvasRef} className="hidden" />

      {error && <p className="text-xs font-medium text-[#ef4444]">{error}</p>}
    </div>
  );
}