export function TixloLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconBox = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const markSize = size === 'sm' ? 16 : 18;
  const textCls = size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <span className={`inline-flex items-center gap-2.5 font-extrabold tracking-tight text-slate-900 ${textCls}`}>
      <span
        aria-hidden="true"
        className={`flex ${iconBox} items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm`}
      >
        <svg width={markSize} height={markSize} viewBox="0 0 24 24" fill="none">
          {/* Bottom-left to top-right ticket stub */}
          <path
            d="M4.5 16.5L16.5 4.5L19.5 7.5L7.5 19.5L4.5 16.5Z"
            fill="currentColor"
            fillOpacity="0.45"
          />
          {/* Top-left to bottom-right ticket stub (crisp overlap) */}
          <path
            d="M4.5 7.5L7.5 4.5L19.5 16.5L16.5 19.5L4.5 7.5Z"
            fill="currentColor"
          />
          {/* Subtle center scan diamond */}
          <path d="M12 9.5L14.5 12L12 14.5L9.5 12L12 9.5Z" fill="#a5f3fc" />
        </svg>
      </span>
      <span>Tixlo</span>
    </span>
  );
}
