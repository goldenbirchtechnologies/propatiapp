// Decorative elevations keep empty galleries distinct from real photographs.
const palettes = {
  residential: ['#e1f1e9', '#b1dace', '#568d81', '#245c55', '#fcfaf0', '#f2b27a'],
  industrial: ['#e6eef5', '#bfd3e4', '#668ca9', '#324f67', '#fafcfb', '#efb479'],
  hospitality: ['#faf0e3', '#efd1b6', '#bf876c', '#784f44', '#fffaf1', '#efa06f'],
  commercial: ['#e2efef', '#abcfd1', '#54878d', '#245761', '#f8faf4', '#efb96f'],
  outdoor_recreation: ['#ebefdc', '#cbdab0', '#879c68', '#415c43', '#fffbee', '#f4ad6a'],
  mixed_use: ['#efecf5', '#cfcce6', '#8b88ad', '#514d75', '#fffaf4', '#ebaf82'],
};

function Palm({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-3 0Q8 -50 0 -106Q13 -60 4 0" />
      {[-1, 1].map((d) => (
        <g key={d} transform={`translate(1 -104) scale(${d} 1)`}>
          <path d="M0 2Q-25 -22 -54 5L-32 -2L-36 2L-17 -1L-20 2Z" />
          <path d="M0 0Q-28 -4 -37 34L-24 17L-25 22L-14 10L-15 15Z" />
          <path d="M0 2Q-4 -28 -37 -31L-26 -24L-30 -25L-15 -15L-19 -16Z" />
        </g>
      ))}
    </g>
  );
}

function Facade({
  x,
  y,
  cols,
  floors,
  skew,
  palette,
  side = false,
  hotel = false,
}: {
  x: number;
  y: number;
  cols: number;
  floors: number;
  skew: number;
  palette: string[];
  side?: boolean;
  hotel?: boolean;
}) {
  const [, light, mid, ink, paper, wood] = palette;
  const w = cols * 34 + 14;
  return (
    <g transform={`translate(${x} ${y}) skewY(${skew})`}>
      <rect width={w} height={floors * 35 + 26} fill={side ? light : paper} />
      <path d={`M-3 1H${w + 3}v5H-3Z`} fill={ink} />
      <rect x={5} y={7} width={w - 10} height={floors * 35} fill={side ? mid : light} />
      {Array.from({ length: floors }, (_, i) => (
        <g key={i} transform={`translate(0 ${i * 35 + 9})`}>
          {Array.from({ length: cols }, (_, j) => (
            <g key={j} transform={`translate(${j * 34 + 9} 0)`}>
              <rect width={29} height={28} fill={ink} />
              <path d="M1 1H28L1 23Z" fill={mid} />
              <path d="M15 0V29M0 5H29" stroke={side ? light : paper} strokeWidth=".9" />
              {j === 0 && !side && !hotel && (
                <g fill={wood}>
                  {[0, 4, 8, 12, 16, 20, 24, 28].map((a) => (
                    <rect key={a} x={a} width={2} height={28} />
                  ))}
                </g>
              )}
              {i < floors - 1 && (
                <path d="M0 30V19M10 30V19M20 30V19M30 30V19" fill="none" stroke={ink} strokeWidth="1" />
              )}
            </g>
          ))}
          {i < floors - 1 && (
            <g>
              <rect x={-3} width={w + 6} y={20} height={1.5} fill={ink} />
              <rect x={-3} width={w + 6} y={27} height={6} fill={side ? light : paper} />
              <rect x={-3} width={w + 6} y={33} height={2} fill={mid} />
            </g>
          )}
        </g>
      ))}
      <rect x={w - 5} y={6} width={5} height={floors * 35 + 15} fill={side ? mid : paper} />
    </g>
  );
}

function Interior({ palette: [sky, light, mid, ink, paper, wood] }: { palette: string[] }) {
  return (
    <svg
      viewBox="0 0 520 240"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <rect width="520" height="240" fill={sky} />
      <path d="M60 0h403v190H60z" fill={paper} />
      <path d="M60 190h403l57 43v7H0v-7z" fill={light} />
      <path d="M250 176h160l72 64H152z" fill={sky} />
      <path d="M264 12h171v166H264z" fill={light} stroke={ink} strokeWidth="5" />
      <circle cx="376" cy="69" r="26" fill={wood} />
      <path d="M267 133l36-22 31 10 55-29 43 19v61H267z" fill={mid} />
      <g fill={ink}>
        <Palm x={331} y={166} size={0.8} />
        <Palm x={389} y={169} size={0.47} />
      </g>
      <path d="M264 48h171m-115-35v161m58-161v161M264 145h170" stroke={ink} strokeWidth="4" />
      <path d="M251 175h193v9H251z" fill={ink} />
      <path d="M102 182h312M99 199h299" stroke={mid} strokeWidth="3" />
      <path d="M121 182h212l35 44H84z" fill={paper} />
      <path d="M123 184h209l27 36H94z" fill={sky} />
      <path d="M148 212h191M153 207h182" stroke={mid} strokeWidth="1.5" />
      <path d="M135 44h64v65h-64z" fill={paper} stroke={ink} strokeWidth="3" />
      <circle cx="158" cy="69" r="14" fill={wood} />
      <path d="M144 89l21-11 10 5 14-15v32h-45z" fill={mid} />
      <path d="M229 0v71" stroke={ink} strokeWidth="2" />
      <circle cx="229" cy="77" r="9" fill={wood} />
      <path d="M207 74q22-39 44 0Z" fill={ink} />
      <path d="M136 171v22m146-22v22" stroke={ink} strokeWidth="8" />
      <rect x="127" y="123" width="166" height="58" rx="12" fill={mid} />
      <path d="M210 124v31" stroke={ink} opacity=".4" />
      <path d="M140 140l26-7 10 27-29 3z" fill={wood} />
      <path d="M245 136l23 4-4 23-26-5z" fill={paper} />
      <rect x="118" y="154" width="184" height="30" rx="6" fill={ink} />
      <rect x="138" y="154" width="143" height="14" rx="6" fill={light} />
      <path d="M228 178l-8 24m75-24 8 24m-41-24v21" stroke={ink} strokeWidth="4" />
      <ellipse cx="262" cy="178" rx="49" ry="7" fill={wood} />
      <path d="M245 162q-5 19 13 15l2-15z" fill={paper} />
      <path
        d="M374 192q4-44 19-75m-19 67q-4-31-23-52m24 36 35-28"
        fill="none"
        stroke={ink}
        strokeWidth="2"
      />
      <path
        d="M381 150q-3-41 24-46-2 33-24 46M372 161q-27-6-34-36 24 3 34 36M389 157q7-26 38-25-8 24-38 25"
        fill={mid}
      />
      <path d="M355 164h41l-6 33h-30z" fill={wood} />
    </svg>
  );
}

export default function Architecture({
  category = 'residential',
  panorama = false,
  unit = false,
}: {
  category?: string;
  panorama?: boolean;
  unit?: boolean;
}) {
  const p = palettes[category as keyof typeof palettes] || palettes.residential;
  if (unit && (category === 'residential' || category === 'hospitality'))
    return <Interior palette={p} />;
  const [sky, light, mid, ink, paper, wood] = p;
  const hotel = category === 'hospitality',
    industrial = category === 'industrial',
    outdoor = category === 'outdoor_recreation';
  const floors = hotel || category === 'commercial' || category === 'mixed_use' ? 4 : 3;
  const y = 192 - floors * 35;
  return (
    <svg
      viewBox={panorama ? '0 0 740 220' : '0 0 520 220'}
      preserveAspectRatio={panorama ? 'xMaxYMax meet' : 'xMidYMax slice'}
      width="100%"
      height="100%"
      aria-hidden="true"
    >
      <rect width="740" height="220" fill={sky} />
      <circle cx={panorama ? 265 : 353} cy={80} r="48" fill={wood} opacity=".83" />
      <g fill={paper} opacity=".9">
        <path d="M60 79q8-7 20-6 12-25 35-7 16-5 23 6l23 7Z" />
        <path d="M394 56q9-6 18-6 9-13 20-7 9-20 30-3 16 1 20 9l21 7Z" />
      </g>
      <path
        d="M145 51q6-1 10 4 2-6 9-8m10-11q4 0 7 3 3-4 7-4m169 55q7-1 10 3 2-5 8-6"
        stroke={ink}
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <g fill={light}>
        {Array.from({ length: 28 }, (_, i) => {
          const h = 30 + ((i * 47) % 69);
          return (
            <g key={i} transform={`translate(${i * 27} ${211 - h})`}>
              <rect width={31} height={h} />
              <path d="M5 0v-6h16v6" />
              <path d="M6 9H24M6 16H24M6 23H24" stroke={sky} strokeWidth="2" />
            </g>
          );
        })}
      </g>
      {panorama && (
        <g fill="none" stroke={mid}>
          <path d="M12 188Q155 170 356 183T745 182" strokeWidth="6" />
          <path d="M194 194L207 40L220 195M224 195L235 68L248 196" strokeWidth="4" />
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              d={`M${46 + i * 15} 177L207 ${44 + i * 10}L${367 - i * 15} 181M235 ${68 + i * 8}L${385 - i * 14} 181`}
            />
          ))}
          <path d="M95 182V204M313 182V206M142 181V200" strokeWidth="4" />
        </g>
      )}
      <g transform={panorama ? 'translate(215 -6) scale(1.12)' : ''}>
        <g fill={mid}>
          <Palm x={137} y={203} size={0.95} />
          <Palm x={415} y={209} size={1.28} />
        </g>
        {industrial ? (
          <g>
            <path d="M122 120l110-55 167 39v96H122Z" fill={light} />
            <path d="M122 120L232 65l66 54v81H122Z" fill={paper} />
            <path d="M114 123l118-58 74 58M232 65l174 39" stroke={ink} strokeWidth="6" fill="none" />
            <path d="M297 120l102-16v98H297Z" fill={mid} />
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`translate(${141 + i * 49} 136)`}>
                <rect width={40} height={62} fill={ink} />
                {[8, 15, 22, 29, 36, 43, 50].map((v) => (
                  <path key={v} d={`M3 ${v}h34`} stroke={mid} strokeWidth="3" />
                ))}
              </g>
            ))}
            {[0, 1, 2, 3, 4].map((i) => (
              <rect key={i} x={304 + i * 19} y={130 - i * 2} width={14} height={22} fill={light} />
            ))}
            <rect x="201" y="101" width="47" height="14" fill={wood} />
          </g>
        ) : outdoor ? (
          <g>
            {[0, 1].map((i) => (
              <g
                key={i}
                transform={`translate(${102 + 125 * i} ${97 - 36 * i}) scale(${0.8 + i * 0.25})`}
              >
                <path d="M0 123L86 0l100 123Z" fill={paper} />
                <path d="M86 0l100 123H98Z" fill={mid} />
                <path d="M30 122l56-95 6 95Z" fill={ink} />
                <path
                  d="M86 1Q51 76 0 123M86 1q50 84 100 122"
                  stroke={wood}
                  fill="none"
                  strokeWidth="5"
                />
              </g>
            ))}
          </g>
        ) : (
          <>
            <Facade x={98} y={130} cols={2} floors={2} skew={-5} palette={p} />
            <Facade x={160} y={y + 10} cols={3} floors={floors} skew={-6} palette={p} hotel={hotel} />
            <Facade x={276} y={y - 2} cols={2} floors={floors} skew={12} palette={p} side />
            <Facade x={319} y={140} cols={2} floors={2} skew={6} palette={p} />
            <path d="M113 206v-34h99v34" fill={paper} />
            <path d="M122 206v-29h81v29" fill={ink} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M123 ${179 + i * 4}h79`} stroke={mid} strokeWidth={2} />
            ))}
          </>
        )}
        <g fill={ink}>
          <Palm x={87} y={210} size={1.13} />
          <Palm x={396} y={207} size={0.83} />
        </g>
      </g>
      <path
        d="M0 205v-29q19-27 49-6 14-5 27 13 25-13 44 12 18-6 25 6h225q10-22 36-14 17-31 39-16 24-41 62-9l237 8v50H0Z"
        fill={mid}
      />
      <path
        d="M0 216v-22q25-17 55-5 16-11 34 8 24-8 34 8h253q8-17 26-9 21-19 35-10 31-21 48-6 29-15 52 8l205 7v23H0Z"
        fill={ink}
      />
      <path d="M0 211h740v9H0Z" fill={light} />
      <path d="M55 215h102m37 0h47m179 0h55m60 0h70" stroke={paper} strokeWidth="2" />
    </svg>
  );
}
