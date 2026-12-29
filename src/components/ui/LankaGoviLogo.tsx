interface LankaGoviMarkProps {
  className?: string;
  animated?: boolean;
  /** Increment key to replay the SVG logo animation */
  animationKey?: number;
}

/**
 * Compact geometric LankaGovi emblem: rounded forest tile with curved soil
 * furrows, rising central stem, unfurling dual leaves, and a golden harvest sun.
 */
export function LankaGoviMark({
  className = '',
  animated = false,
  animationKey = 0,
}: LankaGoviMarkProps) {
  const classes = ['shrink-0 overflow-visible', animated ? 'lg-logo-anim' : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <svg
      key={animated ? animationKey : undefined}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={classes}
      aria-hidden="true"
    >
      {/* Expanding quiet halo ring on intro */}
      {animated && (
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="18"
          stroke="#0D4A2B"
          strokeWidth="1.5"
          className="lg-logo-halo"
        />
      )}

      {/* Rounded deep forest badge */}
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="#0D4A2B"
        className={animated ? 'lg-logo-tile' : undefined}
      />

      {/* Soft inner botanical rim highlight */}
      <rect
        x="6.5"
        y="6.5"
        width="51"
        height="51"
        rx="13.5"
        stroke="#E1EEE5"
        strokeOpacity="0.22"
        strokeWidth="1"
      />

      {/* Curved soil furrow arcs */}
      <path
        d="M15 47.5C22.5 43.2 41.5 43.2 49 47.5"
        stroke="#E1EEE5"
        strokeOpacity="0.88"
        strokeWidth="2.4"
        strokeLinecap="round"
        pathLength={1}
        className={animated ? 'lg-logo-draw-furrow' : undefined}
      />
      <path
        d="M21 51.5C26.5 48.8 37.5 48.8 43 51.5"
        stroke="#E1EEE5"
        strokeOpacity="0.45"
        strokeWidth="1.8"
        strokeLinecap="round"
        pathLength={1}
        className={animated ? 'lg-logo-draw-furrow-2' : undefined}
      />

      {/* Central rising stem */}
      <path
        d="M32 45.5V27.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        pathLength={1}
        className={animated ? 'lg-logo-draw-stem' : undefined}
      />

      {/* Left leaf */}
      <path
        d="M32 37C24 37.2 17.5 32.5 17 24.5C25.2 24.5 30.8 29.5 32 37Z"
        fill="#E1EEE5"
        className={animated ? 'lg-logo-leaf-left' : undefined}
      />

      {/* Right leaf */}
      <path
        d="M32 34C39.2 33.8 45.8 28.8 47 20.5C38.6 20.6 33.4 25.8 32 34Z"
        fill="#84CFA0"
        className={animated ? 'lg-logo-leaf-right' : undefined}
      />

      {/* Small golden harvest sun */}
      <circle
        cx="32"
        cy="17"
        r="3.4"
        fill="#E4B64D"
        className={animated ? 'lg-logo-sun' : undefined}
      />
    </svg>
  );
}
