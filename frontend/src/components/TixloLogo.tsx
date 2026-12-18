export function TixloLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconBox = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const markSize = size === 'sm' ? 20 : 22;
  const textCls = size === 'sm' ? 'text-base' : 'text-lg';
  const gradId1 = size === 'sm' ? 'tixloStubA-sm' : 'tixloStubA-md';
  const gradId2 = size === 'sm' ? 'tixloStubB-sm' : 'tixloStubB-md';

  return (
    <span className={`inline-flex items-center gap-2.5 font-extrabold tracking-tight text-slate-900 ${textCls}`}>
      <span
        aria-hidden="true"
        className={`flex ${iconBox} items-center justify-center rounded-xl bg-[#0B0D23] ring-1 ring-slate-900/10 dark:ring-white/15 shadow-sm`}
      >
        <svg width={markSize} height={markSize} viewBox="0 0 64 64" fill="none">
          <defs>
            <linearGradient id={gradId1} x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4338CA" />
              <stop offset="55%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#D946EF" />
            </linearGradient>
            <linearGradient id={gradId2} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4338CA" />
              <stop offset="50%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          {/* Stub 1: bottom-left to top-right with ticket notches at ends */}
          <path
            d="M11 45 L15 41 A3.5 3.5 0 0 0 19 45 L23 49 L49 23 L45 19 A3.5 3.5 0 0 0 41 15 L45 11 L53 19 L19 53 Z"
            fill={`url(#${gradId1})`}
            opacity="0.92"
          />
          <path
            d="M11 45 L45 11 L53 19 L19 53 Z"
            fill={`url(#${gradId1})`}
            opacity="0.85"
          />
          {/* Stub 2: top-left to bottom-right */}
          <path
            d="M19 11 L53 45 L45 53 L11 19 Z"
            fill={`url(#${gradId2})`}
            opacity="0.88"
          />
          {/* End-cap ticket notches punched out in #0B0D23 */}
          <circle cx="14.5" cy="14.5" r="3.2" fill="#0B0D23" />
          <circle cx="49.5" cy="14.5" r="3.2" fill="#0B0D23" />
          <circle cx="14.5" cy="49.5" r="3.2" fill="#0B0D23" />
          <circle cx="49.5" cy="49.5" r="3.2" fill="#0B0D23" />
          {/* Scanning X cyan-white center diamond */}
          <path d="M32 23 L41 32 L32 41 L23 32 Z" fill="#06B6D4" opacity="0.55" />
          <path d="M32 26 L38 32 L32 38 L26 32 Z" fill="#FFFFFF" />
        </svg>
      </span>
      <span>Tixlo</span>
    </span>
  );
}
