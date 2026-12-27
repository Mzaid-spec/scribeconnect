import { Kalam } from "next/font/google";

const handwriting = Kalam({ weight: "400", subsets: ["latin"] });
const BARS = [14, 30, 46, 24, 38, 18];

/** The idea in one picture: a student speaks, and the words land on the page. */
export function Dictation({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 440" role="img" className={`h-auto w-full ${className}`}
      aria-label="A spoken answer, Demand falls when price rises, being written by hand on an exam answer sheet.">
      <g transform="rotate(-3 300 280)">
        <rect x="102" y="122" width="420" height="290" rx="10" fill="#12208a" />
        <rect x="90" y="110" width="420" height="290" rx="10" fill="#ffffff" />
        <text x="120" y="155" fontSize="22" fontWeight="800" fill="#0f1538">Answer sheet</text>
        <rect x="410" y="134" width="72" height="28" rx="6" fill="none" stroke="#0f1538" strokeWidth="2.5" />
        <text x="446" y="155" fontSize="18" fontWeight="700" textAnchor="middle" fill="#0f1538">Q 1</text>
        {[214, 268, 322, 376].map((y) => (
          <path key={y} d={`M120 ${y}H480`} stroke="#c3caf0" strokeWidth="2.5" />
        ))}
        <g className={handwriting.className} fontSize="38" fill="#2338c9">
          <text x="122" y="206" className="write-1">Demand falls when</text>
          <text x="122" y="260" className="write-2">price rises.</text>
        </g>
        <g transform="translate(312 258) rotate(128)">
          <path d="M0 0-11-30H11z" fill="#f3d6b0" />
          <path d="M0 0-4-11H4z" fill="#0f1538" />
          <path d="M-11-30H11V-160H-11z" fill="#0f1538" />
          <path d="M3-30H11V-160H3z" fill="#39437a" />
          <path d="M-11-160H11V-184a11 11 0 0 0-22 0z" fill="#ffd23f" />
        </g>
      </g>
      <path d="M30 20H318a18 18 0 0 1 18 18V96a18 18 0 0 1-18 18H96L58 148V114H30A18 18 0 0 1 12 96V38A18 18 0 0 1 30 20z" fill="#ffd23f" />
      <g stroke="#0f1538" strokeWidth="7" strokeLinecap="round">
        {BARS.map((height, i) => (
          <path key={i} d={`M${38 + i * 14} ${67 - height / 2}v${height}`} />
        ))}
      </g>
      <text fontSize="21" fontWeight="800" fill="#0f1538">
        <tspan x="134" y="60">“Demand falls</tspan>
        <tspan x="134" y="87">when price rises.”</tspan>
      </text>
    </svg>
  );
}