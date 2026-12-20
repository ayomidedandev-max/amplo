import { MARK, WORDMARK } from "./logo";

// The "a" body and its two rings, and the "mplo" letters, from the logo file.
const [A, BIG_RING, SMALL_RING] = MARK;
const MPLO = WORDMARK.slice(1, 5);

// Runs before anything is drawn: show the splash once per visit, not on every page load,
// not on the public landing page in a normal browser, and never if motion is turned down.
const decide = `try{var s=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
var skip=sessionStorage.getItem("amplo-splash")||(location.pathname==="/"&&!s)||matchMedia("(prefers-reduced-motion: reduce)").matches;
if(skip)document.documentElement.classList.add("no-splash");else sessionStorage.setItem("amplo-splash","1");}
catch(e){document.documentElement.classList.add("no-splash")}`;

/** Opening animation: rings pop out of the "a", then the "a" slides left as "mplo" bounces out. */
export function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: decide }} />
      <div className="splash" aria-hidden="true">
        <svg viewBox="330 1353 2740 749" className="splash-logo">
          <defs>
            <clipPath id="splash-reveal">
              {/* The window "mplo" shows through: starts at the right edge of the "a" and travels with it */}
              <rect className="splash-window" x="905" y="1300" width="2300" height="900" />
            </clipPath>
          </defs>
          <g clipPath="url(#splash-reveal)">
            <g className="splash-mplo">
              {MPLO.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
          </g>
          <g className="splash-mark">
            <path className="splash-a" d={A} />
            <path className="splash-ring splash-ring-1" d={SMALL_RING} />
            <path className="splash-ring splash-ring-2" d={BIG_RING} />
          </g>
        </svg>
      </div>
    </>
  );
}
