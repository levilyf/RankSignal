import { BrandMarkId, SourceMarkId } from '../data/rankSignalModel';

export function RankSignalLogoMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect className="rs-logo-bar rs-logo-bar-1" x="2" y="10" width="3.2" height="8" rx="1.6" fill="#FF5A0A" />
      <rect className="rs-logo-bar rs-logo-bar-2" x="7.2" y="5.5" width="3.2" height="17" rx="1.6" fill="#FF5A0A" />
      <rect className="rs-logo-bar rs-logo-bar-3" x="12.4" y="2.5" width="3.2" height="23" rx="1.6" fill="#FF5A0A" />
      <rect className="rs-logo-bar rs-logo-bar-4" x="17.6" y="6.5" width="3.2" height="15" rx="1.6" fill="#FF5A0A" />
      <rect className="rs-logo-bar rs-logo-bar-5" x="22.8" y="10.5" width="3.2" height="7" rx="1.6" fill="#FF5A0A" />
    </svg>
  );
}

export function SparkleAccentIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M11 2L13.1 8.4L19.5 10.5L13.1 12.6L11 19L8.9 12.6L2.5 10.5L8.9 8.4L11 2Z"
        fill="#FF5A0A"
      />
      <path
        d="M18.5 14.5L19.4 17.1L22 18L19.4 18.9L18.5 21.5L17.6 18.9L15 18L17.6 17.1L18.5 14.5Z"
        fill="#FF8A4C"
      />
    </svg>
  );
}

export function BrandIcon({
  markId,
  className = 'w-5 h-5',
}: {
  markId: BrandMarkId;
  className?: string;
}) {
  switch (markId) {
    case 'ranksignal':
    case 'custom':
      return <RankSignalLogoMark className={className} />;
    case 'google':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
          <path
            d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5Z"
            fill="#4285F4"
          />
          <path
            d="M12 22c2.76 0 5.08-.92 6.77-2.48l-3.3-2.56c-.92.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.23H2.85v2.64A10 10 0 0 0 12 22Z"
            fill="#34A853"
          />
          <path
            d="M6.26 13.71a5.98 5.98 0 0 1 0-3.42V7.65H2.85a10.01 10.01 0 0 0 0 8.7l3.41-2.64Z"
            fill="#FBBC05"
          />
          <path
            d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 3 14.76 2 12 2a10 10 0 0 0-9.15 5.65l3.41 2.64c.81-2.43 3.07-4.23 5.74-4.23Z"
            fill="#EA4335"
          />
        </svg>
      );
    case 'microsoft':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
          <rect x="2.5" y="2.5" width="8.7" height="8.7" fill="#F25022" />
          <rect x="12.8" y="2.5" width="8.7" height="8.7" fill="#7FBA00" />
          <rect x="2.5" y="12.8" width="8.7" height="8.7" fill="#00A4EF" />
          <rect x="12.8" y="12.8" width="8.7" height="8.7" fill="#FFB900" />
        </svg>
      );
    case 'adobe':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
          <path d="M14.4 3H21v18L14.4 3Z" fill="#0D1520" />
          <path d="M9.6 3H3v18L9.6 3Z" fill="#0D1520" />
          <path d="M12 9.6L16.3 21h-3l-1.3-3.5H9.3L12 9.6Z" fill="#0D1520" />
        </svg>
      );
    case 'hubspot':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <circle cx="15.2" cy="11.8" r="3.6" stroke="#FF5A0A" strokeWidth="2.1" />
          <circle cx="15.2" cy="4.4" r="1.6" fill="#FF5A0A" />
          <circle cx="6.2" cy="16.4" r="2.1" fill="#FF5A0A" />
          <circle cx="19.8" cy="18.2" r="1.4" fill="#FF5A0A" />
          <path
            d="M15.2 6v2.2M12.3 13.7l-4.2 2M17.8 14.5l1.4 2.4"
            stroke="#FF5A0A"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'notion':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="3"
            stroke="#0D1520"
            strokeWidth="1.8"
          />
          <path
            d="M8.5 16V8h1.8l4.2 5.4V8h1.7v8h-1.8l-4.2-5.4V16H8.5Z"
            fill="#0D1520"
          />
        </svg>
      );
  }
}

export function SourceMark({
  markId,
  size = 'sm',
}: {
  markId: SourceMarkId;
  size?: 'sm' | 'lg';
}) {
  const box =
    size === 'lg'
      ? 'w-16 h-16 rounded-2xl text-2xl'
      : 'w-7 h-7 rounded-lg text-[11px]';

  switch (markId) {
    case 'g2':
      return (
        <div
          aria-hidden="true"
          className={`${box} bg-white border border-[#EDE5DC] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(13,21,32,0.04)]`}
        >
          <span className="font-display font-extrabold text-[#FF492C] leading-none tracking-tight flex items-start">
            G
            <sup className={size === 'lg' ? 'text-xs mt-1 ml-0.5' : 'text-[8px] mt-0.5'}>
              2
            </sup>
          </span>
        </div>
      );
    case 'forbes':
      return (
        <div
          aria-hidden="true"
          className={`${box} bg-[#111317] text-white flex items-center justify-center shrink-0 font-serif font-bold`}
        >
          F
        </div>
      );
    case 'techcrunch':
      return (
        <div
          aria-hidden="true"
          className={`${box} bg-[#0A9E01] text-white flex items-center justify-center shrink-0 font-display font-extrabold tracking-tighter`}
        >
          TC
        </div>
      );
    case 'sel':
      return (
        <div
          aria-hidden="true"
          className={`${box} bg-[#184C8F] text-white flex items-center justify-center shrink-0 font-display font-bold tracking-tight`}
        >
          SEL
        </div>
      );
    case 'hubspot':
      return (
        <div
          aria-hidden="true"
          className={`${box} bg-white border border-[#EDE5DC] flex items-center justify-center shrink-0`}
        >
          <BrandIcon markId="hubspot" className={size === 'lg' ? 'w-9 h-9' : 'w-4 h-4'} />
        </div>
      );
  }
}
