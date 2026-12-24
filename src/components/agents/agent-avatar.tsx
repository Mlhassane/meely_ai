import Image from "next/image";

type AgentAvatarProps = {
  slug: string;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
};

const SIZES = {
  xs: "size-6 rounded-full",
  sm: "size-8 rounded-xl",
  md: "size-10 rounded-xl",
  lg: "size-12 rounded-2xl",
  xl: "size-[68px] rounded-[22px]",
} as const;

/** Portrait local d'un agent, avec alt vide car son nom est toujours affiché à côté. */
export function AgentAvatar({
  slug,
  name,
  size = "md",
  className = "",
}: AgentAvatarProps) {
  return (
    <span
      className={`relative inline-grid shrink-0 overflow-hidden ring-1 ring-black/5 ${SIZES[size]} ${className}`}
      aria-hidden="true"
      title={name}
    >
      <Image
        src={`/agents/${slug}.png`}
        alt=""
        fill
        sizes="(max-width: 768px) 68px, 68px"
        className="object-cover object-[center_28%]"
      />
    </span>
  );
}
