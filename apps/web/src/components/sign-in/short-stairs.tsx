/** The stairs out of the hole, low enough to leave room for a form on a phone. On wide screens the side blocks continue the ground and the top. */
export function ShortStairs() {
  return (
    <div className="mt-3 flex items-end">
      <div className="h-[60px] flex-1 bg-plum" />
      <svg aria-hidden="true" viewBox="0 0 390 120" className="block h-auto w-full max-w-[390px] flex-none">
        <path d="M0 60 H30 V112 H75 V104 H120 V90 H165 V76 H210 V60 H255 V44 H300 V28 H345 V12 H390 V120 H0 Z" fill="#3A1D28" />
        <path d="M30 60H210" stroke="#3A1D28" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
        <circle cx="52" cy="103" r="9" fill="#FFC02E" />
      </svg>
      <div className="h-[108px] flex-1 bg-plum" />
    </div>
  );
}
