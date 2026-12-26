import { useId } from 'react';

interface AiLogoProps {
  className?: string;
  size?: number;
  variant?: 'mono' | 'prism';
  animated?: boolean;
}

/**
 * Minimalist animated FinSight AI emblem:
 * a precision 4-point prism star encircled by a tilted orbital arc and satellite spark.
 */
export function AiLogo({
  className = '',
  size,
  variant = 'mono',
  animated = true,
}: AiLogoProps) {
  const gradId = useId();
  const isPrism = variant === 'prism';
  const fill = isPrism ? `url(#${gradId})` : 'currentColor';
  const stroke = isPrism ? `url(#${gradId})` : 'currentColor';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={['shrink-0 overflow-visible', animated ? 'fs-ai-logo' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      {isPrism && (
        <defs>
          <linearGradient id={gradId} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6ee7c8" />
            <stop offset="52%" stopColor="#7f9cff" />
            <stop offset="100%" stopColor="#a99cf7" />
          </linearGradient>
        </defs>
      )}

      {/* Minimal tilted orbital ring */}
      <g transform="rotate(-32 12 12)">
        <ellipse
          cx="12"
          cy="12"
          rx="10.2"
          ry="4.2"
          stroke={stroke}
          strokeWidth="1.25"
          strokeOpacity="0.34"
        />
        <ellipse
          cx="12"
          cy="12"
          rx="10.2"
          ry="4.2"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          className={animated ? 'fs-ai-orbit-trace' : undefined}
        />
      </g>

      {/* Precision 4-point AI prism core */}
      <path
        d="M12 3.3C12.75 8.15 15.85 11.25 20.7 12C15.85 12.75 12.75 15.85 12 20.7C11.25 15.85 8.15 12.75 3.3 12C8.15 11.25 11.25 8.15 12 3.3Z"
        fill={fill}
        className={animated ? 'fs-ai-core' : undefined}
      />

      {/* Crisp satellite spark */}
      <circle
        cx="19.2"
        cy="5.1"
        r="1.35"
        fill={fill}
        className={animated ? 'fs-ai-sat' : undefined}
      />
    </svg>
  );
}
