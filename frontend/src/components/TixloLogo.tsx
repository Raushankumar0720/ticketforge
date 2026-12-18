import { Ticket } from 'lucide-react';

export function TixloLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconBox = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textCls = size === 'sm' ? 'text-base' : 'text-lg';
  const svgSize = size === 'sm' ? 11 : 13;

  return (
    <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight text-slate-900 ${textCls}`}>
      <span
        aria-hidden="true"
        className={`flex ${iconBox} items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm`}
      >
        <Ticket size={size === 'sm' ? 14 : 16} />
      </span>

      <span className="inline-flex items-baseline">
        <span className="sr-only">Tixlo</span>
        <span aria-hidden="true" className="inline-flex items-baseline">
          <span>Ti</span>
          <svg
            width={svgSize}
            height={svgSize}
            viewBox="0 0 16 16"
            fill="none"
            className="mx-[0.5px] translate-y-[1.5px] text-violet-600"
          >
            {/* Crossed ticket-scan X */}
            <path
              d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Subtle scan-corner ticks */}
            <path
              d="M2 5V2.5A.5.5 0 0 1 2.5 2H5M11 2h2.5a.5.5 0 0 1 .5.5V5M14 11v2.5a.5.5 0 0 1-.5.5H11M5 14H2.5a.5.5 0 0 1-.5-.5V11"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.45"
            />
          </svg>
          <span>lo</span>
        </span>
      </span>
    </span>
  );
}
