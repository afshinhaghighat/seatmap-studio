/** A lantern made of seats: three curved rows under a cyan stage. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="9" className="logo-bg" />
      <rect x="9" y="6" width="14" height="4" rx="2" className="logo-stage" />
      {[
        [8, 15],
        [12, 16.4],
        [16, 16.8],
        [20, 16.4],
        [24, 15],
        [9.5, 21],
        [14, 22.3],
        [18, 22.3],
        [22.5, 21],
        [12, 26.5],
        [16, 27],
        [20, 26.5],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.75" className={i === 2 || i === 6 ? 'logo-seat on' : 'logo-seat'} />
      ))}
    </svg>
  );
}
