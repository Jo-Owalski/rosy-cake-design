const TONES = {
  rose: { bg: "#F2E4DE", a: "#8E4A52", b: "#FCF9F6", c: "#6F7D5C" },
  sage: { bg: "#E3E7D9", a: "#6F7D5C", b: "#FCF9F6", c: "#8E4A52" },
  chocolate: { bg: "#E9DDD3", a: "#4A3328", b: "#F7F0EC", c: "#B08D57" },
  brass: { bg: "#F4EBDD", a: "#B08D57", b: "#FCF9F6", c: "#8E4A52" },
} as const;

/** Abstract, clearly labelled stand-in until the owner uploads real photography. */
export function PlaceholderArt({ tone = "rose", label, tiers = 3, className = "" }: { tone?: keyof typeof TONES; label: string; tiers?: 1 | 2 | 3; className?: string }) {
  const t = TONES[tone];
  const widths = [150, 112, 76].slice(0, tiers);
  let y = 250;
  return (
    <figure className={`relative overflow-hidden ${className}`} style={{ background: t.bg }}>
      <svg viewBox="0 0 300 320" className="h-full w-full" role="img" aria-label={`Illustration: ${label}`}>
        <circle cx="230" cy="70" r="46" fill={t.c} opacity="0.18" />
        <circle cx="62" cy="96" r="22" fill={t.a} opacity="0.12" />
        <ellipse cx="150" cy="266" rx="112" ry="10" fill={t.a} opacity="0.15" />
        {widths.map((w, i) => {
          const h = 56 - i * 6;
          y -= h;
          return (
            <g key={i}>
              <rect x={150 - w / 2} y={y} width={w} height={h} rx="6" fill={t.b} stroke={t.a} strokeOpacity="0.35" />
              <path d={`M${150 - w / 2} ${y + 10} q ${w / 4} 10 ${w / 2} 0 t ${w / 2} 0`} fill="none" stroke={t.a} strokeWidth="2.5" opacity="0.7" />
            </g>
          );
        })}
        <circle cx="150" cy={y - 6} r="9" fill={t.c} opacity="0.85" />
        <path d={`M138 ${y - 4} q -10 -6 -14 2 q 8 4 14 -2z`} fill={t.a} opacity="0.7" />
      </svg>
      <figcaption className="absolute bottom-2 left-2 rounded-full bg-ivory/85 px-2.5 py-1 text-[11px] text-muted">Illustration · photo to come</figcaption>
    </figure>
  );
}
