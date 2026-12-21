import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Camera, ClipboardList, FolderArchive } from 'lucide-react';
import { ApsLogo } from './ApsLogo';
import { HERO_MUSHOLA_IMAGE } from '../lib/types';
import { getJakartaParts } from '../lib/dateUtils';

interface LandingAuthProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string;
}

export function LandingAuth({ onSignIn, signingIn, authError }: LandingAuthProps) {
  const [nowParts, setNowParts] = useState(() => getJakartaParts());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowParts(getJakartaParts());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#082419] flex flex-col">
      {/* Full-bleed Mushola Padalarang background photo */}
      <img
        src={HERO_MUSHOLA_IMAGE}
        alt="Interior Mushola KCIC Padalarang"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      {/* Measured contrast scrim preserving visibility of the actual mushola photo */}
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#072117]/94 via-[#072117]/74 to-[#072117]/38"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#061C14]/88 via-transparent to-[#061C14]/50"
        aria-hidden="true"
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between gap-6">
        <ApsLogo variant="light" />
        <div className="text-right text-white/90 font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap shrink-0">
          {nowParts.timeFull} WIB
          <span className="hidden sm:inline text-white/55"> · {nowParts.formattedLong}</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-6 md:px-12 py-8 flex flex-col justify-center">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#E3C27A] tracking-wide mb-3">
            Sistem Kerja Operasional · Stasiun Kereta Cepat Padalarang
          </p>

          <h1
            className="text-4xl sm:text-5xl lg:text-[58px] font-bold text-white leading-[1.08] tracking-tight mb-5"
            style={{ textWrap: 'balance' }}
          >
            Mushola KCIC Padalarang
          </h1>

          <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-xl mb-8">
            Platform absensi foto masuk dan pulang kerja, kalender kehadiran harian,
            rencana serta program kerja terstruktur, hingga arsip file laporan foto
            progress dan hasil pekerjaan operasional.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-lg bg-[#D4A948] text-[#0E1E16] font-semibold text-sm sm:text-base hover:bg-[#e1b857] disabled:opacity-70 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{signingIn ? 'Membuka Login...' : 'Masuk dengan Akun Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm text-white/75">
              Dikelola oleh Angkasa Pura Supports (APS)
            </span>
          </div>

          {authError && (
            <div className="mb-6 max-w-lg rounded-lg bg-red-950/80 border border-red-400/40 px-4 py-3 text-sm text-red-100">
              {authError}
            </div>
          )}

          {/* Clean feature strip separated by subtle hairlines */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-8 mt-8 border-t border-white/20 text-white">
            <div className="space-y-1.5">
              <Camera className="w-5 h-5 text-[#E3C27A]" />
              <div className="text-sm font-semibold">Absensi Foto</div>
              <div className="text-xs text-white/70 leading-snug">
                Foto masuk &amp; pulang berikut jam, hari, dan tanggal.
              </div>
            </div>
            <div className="space-y-1.5">
              <CalendarDays className="w-5 h-5 text-[#E3C27A]" />
              <div className="text-sm font-semibold">Kalender Hadir</div>
              <div className="text-xs text-white/70 leading-snug">
                Riwayat tanggal lengkap dengan bukti foto harian.
              </div>
            </div>
            <div className="space-y-1.5">
              <ClipboardList className="w-5 h-5 text-[#E3C27A]" />
              <div className="text-sm font-semibold">Rencana &amp; Program</div>
              <div className="text-xs text-white/70 leading-snug">
                Checklist kerja &amp; target operasional terstruktur.
              </div>
            </div>
            <div className="space-y-1.5">
              <FolderArchive className="w-5 h-5 text-[#E3C27A]" />
              <div className="text-sm font-semibold">Arsip Laporan Foto</div>
              <div className="text-xs text-white/70 leading-snug">
                Penyimpanan folder foto progress &amp; hasil kerja.
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Subtle footer */}
      <footer className="relative z-10 w-full px-6 md:px-12 py-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-white/65">
        <span>© {nowParts.year} Mushola KCIC Padalarang · Angkasa Pura Supports</span>
        <span className="font-mono tabular-nums">Zona Waktu: WIB (Asia/Jakarta)</span>
      </footer>
    </div>
  );
}
