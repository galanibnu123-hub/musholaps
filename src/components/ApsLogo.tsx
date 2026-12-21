interface ApsLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

/**
 * Geometric emblem inspired by Angkasa Pura Supports (APS) identity
 * as displayed inside Mushola KCIC Padalarang.
 */
export function ApsLogo({ variant = 'dark', compact = false, className = '' }: ApsLogoProps) {
  const titleColor = variant === 'light' ? 'text-white' : 'text-[#0E3F74]';
  const supportColor = variant === 'light' ? 'text-[#FCA5A5]' : 'text-[#C8232C]';
  const subColor = variant === 'light' ? 'text-white/75' : 'text-[#52635A]';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      <svg
        width={compact ? 30 : 38}
        height={compact ? 30 : 38}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="48"
          height="48"
          rx="10"
          fill={variant === 'light' ? 'rgba(255,255,255,0.95)' : '#FFFFFF'}
        />
        {/* Outer diagonal wing blades echoing APS diamond star */}
        <path d="M24 6L30.5 18.5L24 23L17.5 18.5L24 6Z" fill="#0B5091" />
        <path d="M24 42L17.5 29.5L24 25L30.5 29.5L24 42Z" fill="#0B5091" />
        <path d="M6 24L18.5 17.5L23 24L18.5 30.5L6 24Z" fill="#C8232C" />
        <path d="M42 24L29.5 30.5L25 24L29.5 17.5L42 24Z" fill="#C8232C" />
        {/* Center gold core */}
        <path d="M24 19L29 24L24 29L19 24L24 19Z" fill="#D4A948" />
        <circle cx="24" cy="24" r="2.2" fill="#FFFFFF" />
      </svg>

      <div className="leading-tight">
        <div className={`font-bold tracking-tight whitespace-nowrap ${compact ? 'text-[13px]' : 'text-[15px]'}`}>
          <span className={titleColor}>Angkasa Pura </span>
          <span className={supportColor}>SUPPORTS</span>
        </div>
        {!compact && (
          <div className={`text-[11px] font-medium whitespace-nowrap ${subColor}`}>
            APS · Stasiun KCIC Padalarang
          </div>
        )}
      </div>
    </div>
  );
}
