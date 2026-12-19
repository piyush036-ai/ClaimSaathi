import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  X,
} from "lucide-react";

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaptureFile: (file: File) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCaptureFile,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(
    null
  );
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const clearPreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setCapturedPreviewUrl(null);
    setCapturedBlob(null);
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Camera API is not supported in this browser context (requires HTTPS or localhost)."
        );
        return;
      }

      setStarting(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setHasMultipleCameras(videoInputs.length > 1);
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            "Camera permission was denied. Allow camera access in your browser address bar and click Retry."
          );
        } else if (
          name === "NotFoundError" ||
          name === "DevicesNotFoundError"
        ) {
          setCameraError(
            "No camera device was detected on this computer. Connect a webcam or use 'Select PDF / Photos' to upload an existing file."
          );
        } else if (name === "NotReadableError") {
          setCameraError(
            "Your camera is currently in use by another application. Close the other app and click Retry."
          );
        } else {
          const msg = err instanceof Error ? err.message : String(err);
          setCameraError(`Could not access camera: ${msg}`);
        }
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      clearPreviewUrl();
      setCameraError(null);
      return;
    }

    void startCamera(facingMode);

    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, startCamera, stopStream, clearPreviewUrl]);

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Failed to capture photo frame from camera.");
          return;
        }
        stopStream();
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        setCapturedBlob(blob);
        setCapturedPreviewUrl(url);
      },
      "image/jpeg",
      0.92
    );
  };

  const handleRetake = () => {
    clearPreviewUrl();
    void startCamera(facingMode);
  };

  const handleConfirmPhoto = () => {
    if (!capturedBlob) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const file = new File([capturedBlob], `camera_capture_${stamp}.jpg`, {
      type: "image/jpeg",
    });
    onCaptureFile(file);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Capture Document Photo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs"
    >
      <div className="soft-shadow w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-[#E8ECEF] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Camera className="h-5 w-5 text-[#0F766E]" />
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Capture Document Photo
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            title="Close camera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex aspect-[4/3] w-full items-center justify-center bg-[#0F172A]">
          {cameraError ? (
            <div className="mx-auto max-w-md space-y-4 px-6 text-center text-white">
              <AlertCircle className="mx-auto h-10 w-10 text-rose-400" />
              <p className="text-sm leading-relaxed text-slate-200">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0D5E58]"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Camera
              </button>
            </div>
          ) : capturedPreviewUrl ? (
            <img
              src={capturedPreviewUrl}
              alt="Captured document preview"
              className="h-full w-full object-contain"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="h-full w-full object-contain"
              />
              {starting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/80 text-xs font-semibold text-white">
                  <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
                  Starting live camera…
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8ECEF] bg-slate-50 px-5 py-4">
          <p className="text-xs text-slate-500">
            Hold the bill or prescription flat and well-lit so text and amounts
            are clearly legible.
          </p>

          <div className="ml-auto flex items-center gap-3">
            {capturedPreviewUrl ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E8ECEF] bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  Retake
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0D5E58]"
                >
                  <Check className="h-4 w-4" />
                  Use This Photo
                </button>
              </>
            ) : (
              <>
                {hasMultipleCameras && !cameraError && (
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() =>
                      setFacingMode((prev) =>
                        prev === "environment" ? "user" : "environment"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8ECEF] bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <SwitchCamera className="h-4 w-4" />
                    Switch Camera
                  </button>
                )}
                <button
                  type="button"
                  disabled={starting || Boolean(cameraError)}
                  onClick={handleSnapPhoto}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#0D5E58] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Camera className="h-4 w-4" />
                  Capture Photo
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
