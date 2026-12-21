import { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, SwitchCamera, Upload, X } from 'lucide-react';
import { compressImageToDataUrl, type CompressedPhoto } from '../lib/photoUpload';
import { formatBytes } from '../lib/dateUtils';

interface PhotoCaptureProps {
  label: string;
  helperText?: string;
  value: CompressedPhoto | null;
  onChange: (photo: CompressedPhoto | null) => void;
  stampText?: string;
  defaultFacing?: 'user' | 'environment';
}

export function PhotoCapture({
  label,
  helperText,
  value,
  onChange,
  stampText,
  defaultFacing = 'environment',
}: PhotoCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(defaultFacing);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'user' | 'environment') => {
    setErrorMsg('');
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Kamera langsung tidak tersedia pada browser ini. Silakan unggah file foto.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setFacingMode(mode);
      setCameraOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setErrorMsg('Izin kamera ditolak atau kamera tidak ditemukan. Gunakan tombol Pilih File.');
      setCameraOpen(false);
    }
  };

  const handleCaptureSnapshot = async () => {
    const video = videoRef.current;
    if (!video) return;
    setBusy(true);
    setErrorMsg('');

    try {
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 960;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Tidak dapat mengambil gambar dari kamera.');

      if (facingMode === 'user') {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);

      if (stampText) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const barH = Math.max(40, Math.round(h * 0.065));
        ctx.fillStyle = 'rgba(8, 36, 25, 0.78)';
        ctx.fillRect(0, h - barH, w, barH);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 ${Math.max(15, Math.round(h * 0.024))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(stampText, 18, h - barH / 2 + 6);
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
      );
      if (!blob) throw new Error('Gagal memproses hasil jepretan kamera.');

      const compressed = await compressImageToDataUrl(blob, 1440, 0.84);
      onChange(compressed);
      stopCamera();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengambil foto.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Harap pilih file gambar berformat JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('Ukuran file maksimal 15 MB sebelum kompresi.');
      return;
    }

    setBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file, 1440, 0.84);
      onChange(compressed);
      stopCamera();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses file foto.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-semibold text-[#111C16]">{label}</label>
        {value && (
          <span className="text-xs text-[#52635A] font-mono tabular-nums">
            {value.width}×{value.height} · {formatBytes(value.sizeBytes)}
          </span>
        )}
      </div>

      {helperText && <p className="text-xs text-[#52635A]">{helperText}</p>}

      {cameraOpen ? (
        <div className="relative rounded-xl overflow-hidden bg-[#082419] border border-[#0D4A32]">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full aspect-[4/3] object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
          {stampText && (
            <div className="px-3 py-2 bg-[#082419]/85 text-white text-xs font-mono tabular-nums border-t border-white/10">
              {stampText}
            </div>
          )}
          <div className="p-3 bg-[#082419] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => startCamera(facingMode === 'user' ? 'environment' : 'user')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap"
            >
              <SwitchCamera className="w-4 h-4" />
              Ganti Kamera
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCaptureSnapshot}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#D4A948] text-[#111C16] hover:bg-[#e1b857] rounded-lg transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {busy ? 'Memproses...' : 'Ambil Foto'}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white/80 hover:text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              Batal
            </button>
          </div>
        </div>
      ) : value ? (
        <div className="relative rounded-xl overflow-hidden border border-[#E0E6E2] bg-white">
          <img
            src={value.dataUrl}
            alt="Pratinjau foto"
            className="w-full max-h-80 object-cover"
          />
          <div className="p-3 flex items-center justify-between gap-2 border-t border-[#E0E6E2] bg-[#F6F8F6]">
            <span className="text-xs text-[#0D4A32] font-medium truncate">
              Foto siap diunggah ke arsip
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111C16] bg-white border border-[#D4DDD7] hover:bg-[#EBF3EF] rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Ulang Kamera
              </button>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                Hapus
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files?.[0]);
          }}
          className="rounded-xl border border-dashed border-[#BFCBC3] bg-[#FAFBF9] p-6 text-center"
        >
          <p className="text-sm font-medium text-[#111C16] mb-1">
            {busy ? 'Sedang memproses gambar...' : 'Ambil foto langsung atau unggah dari galeri'}
          </p>
          <p className="text-xs text-[#52635A] mb-4">
            Mendukung JPG, PNG, WebP · dikompresi otomatis agar ringan &amp; tajam
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0D4A32] text-white rounded-lg hover:bg-[#083322] transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Buka Kamera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white text-[#111C16] border border-[#CFD8D2] rounded-lg hover:bg-[#EBF3EF] transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Pilih File Foto
            </button>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFileChange(e.target.files?.[0])}
      />

      {errorMsg && (
        <p className="text-xs text-red-700 font-medium">{errorMsg}</p>
      )}
    </div>
  );
}
