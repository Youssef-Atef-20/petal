interface PetalLogoProps {
  className?: string;
}

export function PetalLogo({ className = 'h-7 w-7' }: PetalLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width="28"
      height="28"
      aria-hidden="true"
      className={className}
    >
      <rect width="64" height="64" rx="16" fill="#FBF6F1" />
      <path
        d="M32 8C32 8 50 22.5 50 38.5C50 48.5 41.9 56 32 56C22.1 56 14 48.5 14 38.5C14 22.5 32 8 32 8Z"
        fill="#5E1F2E"
      />
      <path
        d="M32 21C32 21 32 42 32 51"
        stroke="#FBF6F1"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}
