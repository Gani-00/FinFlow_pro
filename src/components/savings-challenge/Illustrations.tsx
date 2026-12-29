interface CoinJarIllustrationProps {
  progressPercent: number;
  className?: string;
}

/**
 * Custom vector coin jar illustration whose coin fill rises dynamically
 * with the user's real challenge progress percentage (0-100).
 */
export function CoinJarIllustration({
  progressPercent,
  className = "w-32 h-32 sm:w-36 sm:h-36",
}: CoinJarIllustrationProps) {
  const clamped = Math.max(0, Math.min(100, progressPercent));
  // Fill height inside jar interior (y=46..118 => height 72)
  const fillHeight = clamped === 0 ? 8 : Math.max(12, (clamped / 100) * 68);
  const fillY = 118 - fillHeight;

  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={`Savings jar illustration at ${clamped.toFixed(0)} percent full`}
    >
      <defs>
        <linearGradient id="jarGlassGrad" x1="25" y1="30" x2="115" y2="125" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" stopOpacity="0.48" />
          <stop offset="0.5" stopColor="#E0E7FF" stopOpacity="0.22" />
          <stop offset="1" stopColor="#C4B5FD" stopOpacity="0.38" />
        </linearGradient>
        <linearGradient id="jarLidGrad" x1="40" y1="16" x2="100" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE68A" />
          <stop offset="0.5" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="coinGoldGrad" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#FEF08A" />
          <stop offset="0.5" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="coinFillGrad" x1="70" y1="45" x2="70" y2="120" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="0.55" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#B45309" />
        </linearGradient>
        <clipPath id="jarInteriorClip">
          <rect x="33" y="42" width="74" height="78" rx="22" />
        </clipPath>
      </defs>

      {/* Soft ambient glow */}
      <ellipse cx="70" cy="126" rx="46" ry="8" fill="#1E1B4B" fillOpacity="0.28" />

      {/* Decorative side stacked coins */}
      <g>
        <ellipse cx="23" cy="120" rx="11" ry="4.5" fill="#B45309" />
        <ellipse cx="23" cy="117" rx="11" ry="4.5" fill="#FBBF24" />
        <ellipse cx="23" cy="113" rx="11" ry="4.5" fill="#B45309" />
        <ellipse cx="23" cy="110" rx="11" ry="4.5" fill="#FDE047" />
        <ellipse cx="23" cy="106" rx="11" ry="4.5" fill="#D97706" />
        <ellipse cx="23" cy="103" rx="11" ry="4.5" fill="#FEF08A" />
      </g>

      {/* Jar body backdrop */}
      <rect x="29" y="38" width="82" height="84" rx="24" fill="#312E81" fillOpacity="0.24" />

      {/* Dynamic coin fill inside jar */}
      <g clipPath="url(#jarInteriorClip)">
        <rect x="33" y={fillY} width="74" height={fillHeight + 4} fill="url(#coinFillGrad)" />
        {/* Textured coin rows inside fill */}
        {[0, 1, 2, 3, 4].map((row) => {
          const cy = 114 - row * 12;
          if (cy < fillY - 2) return null;
          return (
            <g key={row} opacity="0.72">
              <ellipse cx="48" cy={cy} rx="12" ry="4.5" fill="#FDE047" stroke="#B45309" strokeWidth="1" />
              <ellipse cx="71" cy={cy - 2} rx="12" ry="4.5" fill="#FBBF24" stroke="#B45309" strokeWidth="1" />
              <ellipse cx="92" cy={cy + 1} rx="11" ry="4.5" fill="#FEF08A" stroke="#B45309" strokeWidth="1" />
            </g>
          );
        })}
      </g>

      {/* Floating coin dropping into jar */}
      <g>
        <circle cx="70" cy="10" r="7" fill="url(#coinGoldGrad)" stroke="#B45309" strokeWidth="1.2" />
        <text x="70" y="13.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#78350F">
          ₹
        </text>
      </g>

      {/* Jar neck & lid */}
      <rect x="44" y="31" width="52" height="10" rx="4" fill="#E0E7FF" fillOpacity="0.55" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.5" />
      <rect x="39" y="21" width="62" height="12" rx="5" fill="url(#jarLidGrad)" stroke="#FEF3C7" strokeWidth="1.2" />
      <line x1="48" y1="23" x2="48" y2="31" stroke="#B45309" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="62" y1="23" x2="62" y2="31" stroke="#B45309" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="78" y1="23" x2="78" y2="31" stroke="#B45309" strokeOpacity="0.35" strokeWidth="1.5" />
      <line x1="92" y1="23" x2="92" y2="31" stroke="#B45309" strokeOpacity="0.35" strokeWidth="1.5" />

      {/* Outer glass outline & reflections */}
      <rect
        x="29"
        y="38"
        width="82"
        height="84"
        rx="24"
        fill="url(#jarGlassGrad)"
        stroke="#FFFFFF"
        strokeOpacity="0.82"
        strokeWidth="2.2"
      />
      <path d="M41 52C38.5 58 38.5 92 41 102" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M48 48V52" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="3" strokeLinecap="round" />

      {/* Center badge */}
      <rect x="44" y="68" width="52" height="28" rx="9" fill="#FFFFFF" fillOpacity="0.93" stroke="#DDD6FE" strokeWidth="1.5" />
      <text x="70" y="81" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#4C1D95">
        ₹66,795
      </text>
      <text x="70" y="91" textAnchor="middle" fontSize="7" fontWeight="700" fill="#6D28D9">
        2027 GOAL
      </text>

      {/* Subtle sparkles */}
      <path d="M114 44L116 49L121 51L116 53L114 58L112 53L107 51L112 49L114 44Z" fill="#FEF08A" />
      <circle cx="24" cy="46" r="2.5" fill="#C4B5FD" />
      <circle cx="118" cy="76" r="2" fill="#93C5FD" />
    </svg>
  );
}

interface TrophyIllustrationProps {
  achieved?: boolean;
  className?: string;
}

/**
 * Custom vector trophy illustration for the Final Goal card.
 */
export function TrophyIllustration({
  achieved = false,
  className = "w-20 h-20",
}: TrophyIllustrationProps) {
  return (
    <svg
      viewBox="0 0 110 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={achieved ? "Completed 365 days gold trophy" : "365 days goal trophy"}
    >
      <defs>
        <linearGradient id="trophyGoldMain" x1="28" y1="22" x2="82" y2="76" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FEF08A" />
          <stop offset="0.45" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="trophyBaseGrad" x1="36" y1="80" x2="74" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6D28D9" />
          <stop offset="1" stopColor="#4338CA" />
        </linearGradient>
      </defs>

      {/* Shadow */}
      <ellipse cx="55" cy="99" rx="28" ry="5.5" fill="#6D28D9" fillOpacity="0.16" />

      {/* Left & Right handles */}
      <path
        d="M32 32H22C20 44 25 53 35 55"
        stroke="#F59E0B"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M78 32H88C90 44 85 53 75 55"
        stroke="#D97706"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Cup */}
      <path
        d="M31 24H79V47C79 61.5 68.2 72 55 72C41.8 72 31 61.5 31 47V24Z"
        fill="url(#trophyGoldMain)"
        stroke="#FDE68A"
        strokeWidth="1.5"
      />

      {/* Highlight sheen */}
      <path d="M40 31V46C40 53 43 58 47 61" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" />

      {/* Rim */}
      <rect x="27" y="19" width="56" height="8" rx="4" fill="#FDE047" stroke="#D97706" strokeWidth="1" />

      {/* Stem & pedestal */}
      <rect x="49" y="70" width="12" height="12" fill="#D97706" />
      <rect x="41" y="79" width="28" height="6" rx="3" fill="#FBBF24" />
      <rect x="33" y="84" width="44" height="12" rx="4" fill="url(#trophyBaseGrad)" />
      <rect x="43" y="88" width="24" height="4" rx="2" fill="#E9D5FF" fillOpacity="0.65" />

      {/* Center star */}
      <path
        d="M55 37L58 43.2L64.8 44.1L59.9 48.8L61.1 55.5L55 52.3L48.9 55.5L50.1 48.8L45.2 44.1L52 43.2L55 37Z"
        fill={achieved ? "#FFFFFF" : "#FFFBEB"}
        stroke="#B45309"
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* Sparkles */}
      <path
        d="M90 16L92 21L97 23L92 25L90 30L88 25L83 23L88 21L90 16Z"
        fill={achieved ? "#F59E0B" : "#A78BFA"}
      />
      <path
        d="M20 18L21.4 21.6L25 23L21.4 24.4L20 28L18.6 24.4L15 23L18.6 21.6L20 18Z"
        fill={achieved ? "#FDE047" : "#60A5FA"}
      />
      {achieved && (
        <>
          <circle cx="14" cy="48" r="3" fill="#34D399" />
          <circle cx="96" cy="46" r="3" fill="#F472B6" />
        </>
      )}
    </svg>
  );
}
