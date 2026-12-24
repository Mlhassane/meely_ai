import Image from "next/image";

type MeelyLogoProps = {
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  iconOnly?: boolean;
  className?: string;
  wordmarkClassName?: string;
};

const ICON_SIZES = {
  xs: "size-5",
  sm: "size-7",
  md: "size-9",
  lg: "size-11",
  xl: "size-14",
} as const;

/** Logo Meely partagé par l'accueil, l'authentification et l'espace connecté. */
export function MeelyLogo({
  size = "md",
  iconOnly = false,
  className = "",
  wordmarkClassName = "",
}: MeelyLogoProps) {
  const pixels = { xs: 20, sm: 28, md: 36, lg: 44, xl: 56 }[size];

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className={`relative inline-block shrink-0 ${ICON_SIZES[size]}`}>
        <Image
          src="/brand/meely-logo.png"
          alt={iconOnly ? "Meely" : ""}
          aria-hidden={iconOnly ? undefined : true}
          fill
          sizes={`${pixels}px`}
          className="object-contain"
          priority={size === "xl"}
        />
      </span>
      {!iconOnly ? <span className={wordmarkClassName}>Meely</span> : null}
    </span>
  );
}

/** Icône compacte utilisée seule dans les bulles et petits repères. */
export function LogoMark() {
  return <MeelyLogo size="xs" iconOnly />;
}
