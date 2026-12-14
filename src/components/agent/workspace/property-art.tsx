import { Building2, Hotel, TentTree, Warehouse, House, Store, DoorOpen } from 'lucide-react';

/** Decorative elevation. The two facades share a corner and opposite slopes. */
function Block({ x, y, floors, width }: { x: number; y: number; floors: number; width: number }) {
  return (
    <g transform={`translate(${x} ${y})`} strokeLinejoin="round">
      {[false, true].map((shadow) => (
        <g key={String(shadow)} transform={shadow ? 'scale(-.63 1) skewY(12)' : 'skewY(12)'}>
          <rect width={width} height={floors * 23 + 14} fill={shadow ? '#9ed6bd' : '#ecfff4'} />
          <rect x="5" y="-6" width={width - 11} height="6" fill={shadow ? '#95cbb5' : '#d0efde'} />
          {Array.from({ length: floors }, (_, i) => (
            <g key={i} transform={`translate(0 ${i * 23 + 4})`}>
              <rect x="5" width={width - 12} height="19" fill={shadow ? '#6da98f' : '#a3dac6'} />
              {Array.from({ length: Math.floor((width - 17) / 10) }, (_, j) => (
                <path key={j} d={`M${15 + j * 10} 0v18`} />
              ))}
              <path d={`M0 9h${width - 6}v10H0Z`} fill="#e3f9e9" fillOpacity=".65" />
              <path d={`M0 17h${width}v5H0Z`} fill={shadow ? '#afe4cc' : '#effff7'} />
            </g>
          ))}
          {!shadow && <rect x={width * 0.62} width="9" height={floors * 23 + 14} fill="#d1eedc" />}
        </g>
      ))}
    </g>
  );
}

export function Skyline() {
  return (
    <svg aria-hidden viewBox="0 0 380 210" fill="none" stroke="#42866e" strokeWidth=".9">
      <circle cx="242" cy="106" r="95" fill="#acedd1" stroke="none" />
      <g strokeOpacity=".4">
        <path d="M0 197h380M10 155h35v-48h32v28h14V93h36v85h170v-72h17V68h26v66h40M12 95h52m-25-5h50M286 47h64m-28 6h50" />
        <path d="M49 112v72m5-72v72m5-72v72m5-72v72m259-109v124m6-124v124m6-124v124" />
      </g>
      <path d="M115 44l8 3 7-7m9 15 5 2 6-4m-46 11 6 1 4-4" />
      <Block x={211} y={20} width={83} floors={9} />
      <Block x={120} y={81} width={80} floors={6} />
      <Block x={276} y={126} width={64} floors={4} />
      {[
        { x: 60, y: 125 },
        { x: 25, y: 159 },
        { x: 338, y: 105 },
        { x: 364, y: 148 },
      ].map(({ x, y }) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 0Q4 39 -4 109M0 0Q7 40 1 109" fill="#b0d7b8" strokeWidth="1.4" />
          {[-1, 1].map((side) => (
            <g key={side} transform={`scale(${side} 1)`}>
              <path
                d="M0 0Q-10-21-33-14Q-11-10 0 0Q-29-17-40 7Q-18-3 0 0Q-24 2-25 29Q-13 9 0 0Q-12 19-4 32Q-5 20 0 0"
                fill="#69ab89"
              />
            </g>
          ))}
        </g>
      ))}
      <path
        d="M0 210q0-18 28-11q12-31 48-8q8-20 29-11q11-42 43-9q21-14 38 13q19-18 36 9q9-17 26-11q14-16 27 3q10-31 33-16q13-19 34 0q26-9 38 20v21"
        fill="#91d0af"
      />
      <path
        d="M38 210q15-20 37-4q10-24 33-7q21-24 54-2q21-7 32 13m50 0q13-25 36-15q15-25 31-12q18-11 30 7q21-8 39 2v18"
        fill="#61ac89"
      />
    </svg>
  );
}

export function PropertyArt({
  src,
  name,
  category = '',
  className,
}: {
  src: string | null;
  name: string;
  category?: string;
  className: string;
}) {
  const [Icon, tone] = /warehouse|industrial|storage|loading/i.test(category)
    ? [Warehouse, 'bg-[#e3edfa] text-[#41628c]']
    : /hotel|hospitality/i.test(category)
      ? [Hotel, 'bg-[#ffeed5] text-[#8b5527]']
      : /tent|outdoor/i.test(category)
        ? [TentTree, 'bg-[#e3efd6] text-[#45714b]']
        : /commercial|shop/i.test(category)
          ? [Store, 'bg-[#f9e5de] text-[#97553d]']
          : /residential|house/i.test(category)
            ? [House, 'bg-[#d8efed] text-[#327370]']
            : [category === 'unit' ? DoorOpen : Building2, 'bg-[#d9eee5] text-[#256b58]'];
  return (
    <span className={className}>
      {src ? (
        <img loading="lazy" src={src} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span className={`flex h-full w-full items-center justify-center ${tone}`} aria-hidden>
          <Icon className="h-[52%] w-[52%]" strokeWidth={1.45} />
        </span>
      )}
    </span>
  );
}
