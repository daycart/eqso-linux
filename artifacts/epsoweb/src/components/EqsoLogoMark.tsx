interface EqsoLogoMarkProps {
  className?: string;
}

export function EqsoLogoMark({ className = "" }: EqsoLogoMarkProps) {
  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="128" height="128" rx="28" fill="#D6EB69" />
      <text
        x="13"
        y="80"
        fill="#292238"
        fontFamily="Arial, sans-serif"
        fontSize="55"
        fontWeight="800"
        letterSpacing="-5"
      >
        eQ
      </text>
      <g
        fill="none"
        stroke="#292238"
        strokeLinecap="round"
        strokeWidth="4"
      >
        <path d="M83 47c10 7 10 27 0 34" />
        <path d="M92 39c17 11 17 39 0 50" />
      </g>
    </svg>
  );
}
