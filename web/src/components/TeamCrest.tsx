import { teamFlag } from "../lib/flags";

type Size = "sm" | "md" | "lg";

const SIZE = {
  sm: { flag: "text-2xl", name: "text-sm" },
  md: { flag: "text-4xl", name: "text-base font-semibold" },
  lg: { flag: "text-6xl", name: "text-lg font-bold" },
};

export function TeamCrest({
  code,
  name,
  size = "md",
  align = "center",
}: {
  code: string;
  name: string;
  size?: Size;
  align?: "left" | "center" | "right";
}) {
  const s = SIZE[size];
  const alignCls = align === "left" ? "items-start" : align === "right" ? "items-end" : "items-center";
  return (
    <div className={`flex flex-col ${alignCls} gap-1`}>
      <div className={s.flag} aria-hidden>{teamFlag(code)}</div>
      <div className={`${s.name} text-center leading-tight max-w-[10rem]`}>{name}</div>
    </div>
  );
}
