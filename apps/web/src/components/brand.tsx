/** The brand of docs/redesign/screens: the hole with the yellow dot, the stairs out of it and the name. */
export function Brand() {
  return (
    <span className="flex items-center gap-2 font-heading text-[22px] font-extrabold">
      <svg aria-hidden="true" width="30" height="20" viewBox="0 0 30 20">
        <path d="M0 2h5v14h7v-3h4v-3h4V6h4V2h6v18H0z" fill="#3A1D28" />
        <circle cx="8.5" cy="13" r="3" fill="#FFC02E" />
      </svg>
      dápé
    </span>
  );
}
