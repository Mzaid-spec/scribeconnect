/** The coloured heading at the top of every page. */
export function Band({
  title, intro, action, stats, children,
}: {
  title: string;
  intro?: React.ReactNode;
  action?: React.ReactNode;
  stats?: { label: string; value: number }[];
  children?: React.ReactNode;
}) {
  return (
    <div className="band band-top space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <h1>{title}</h1>
          {intro && <div className="max-w-prose text-[#e3e7ff]">{intro}</div>}
        </div>
        {action}
      </div>
      {stats && (
        <dl className="grid grid-cols-3 gap-3 sm:max-w-xl">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse justify-end">
              <dt className="leading-tight text-[#e3e7ff]">{stat.label}</dt>
              <dd className="text-4xl font-extrabold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </div>
  );
}