interface PetalLogoProps {
  className?: string;
}

export function PetalLogo({ className = 'h-7 w-7' }: PetalLogoProps) {
  return (
    <img
      src="/logo-petal.webp"
      alt=""
      width={28}
      height={28}
      decoding="async"
      aria-hidden="true"
      className={`rounded-[10px] object-cover ${className}`}
    />
  );
}
