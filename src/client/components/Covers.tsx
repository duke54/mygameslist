import type { ReactNode } from "react";

/** The sign-in picture: a tilted wall of imaginary game covers. */
export function Covers() {
  const column = (scenes: ReactNode[], offset: string) => (
    <div className={`grid content-start gap-5 ${offset}`}>
      {scenes.map((scene, i) => (
        <svg key={i} viewBox="0 0 200 280" className="w-full rounded-card shadow-[0_18px_40px_rgb(0_0_0/0.5)]">
          {scene}
        </svg>
      ))}
    </div>
  );
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <div className="absolute -top-28 right-[-60px] grid w-[820px] rotate-[8deg] grid-cols-4 gap-5 max-lg:opacity-40">
        {column([<Canyon key="a" />, <Racer key="b" />, <Reef key="c" />], "pt-24")}
        {column([<Castle key="a" />, <Orbit key="b" />, <Canyon key="c" />], "")}
        {column([<Reef key="a" />, <Forest key="b" />, <Castle key="c" />], "pt-16")}
        {column([<Racer key="a" />, <Canyon key="b" />, <Orbit key="c" />], "-mt-8")}
      </div>
      <div className="absolute inset-0 bg-linear-to-r from-page from-30% via-page/80 via-50% to-page/10" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-page to-transparent" />
    </div>
  );
}

function Canyon() {
  return (
    <>
      <rect width="200" height="280" fill="#f9a35a" />
      <circle cx="132" cy="96" r="44" fill="#ffe0a3" />
      <path d="M0 150 40 120 78 140 120 104 200 150V280H0Z" fill="#e2603f" />
      <path d="M0 190 52 158 70 176 128 150 200 200V280H0Z" fill="#a62f4a" />
      <path d="M0 236Q70 196 200 246V280H0Z" fill="#4d1740" />
      <path d="M92 214l5-20 7 1 3 22zM97 194a6 6 0 1 1 7 0z" fill="#1d0a22" />
      <path d="M104 198l26-14-2 4-24 14z" fill="#1d0a22" />
    </>
  );
}

function Castle() {
  return (
    <>
      <rect width="200" height="280" fill="#2b2f7a" />
      <circle cx="58" cy="66" r="26" fill="#dfe4ff" />
      <circle cx="68" cy="60" r="24" fill="#2b2f7a" />
      <path d="M0 200 60 150 200 210V280H0Z" fill="#1d1f55" />
      <path d="M84 222V120l12-22 12 22v30h18v-46l14-26 14 26v118z" fill="#5a5fd0" />
      <path d="M96 98l12 22v102h-12zM140 78l14 26v118h-14z" fill="#3f43a3" />
      <path d="M92 134h6v12h-6zM132 122h6v14h-6zM112 190a9 9 0 0 1 18 0v32h-18z" fill="#ffd166" />
      <path d="M0 232Q90 200 200 240V280H0Z" fill="#11123a" />
    </>
  );
}

function Orbit() {
  return (
    <>
      <rect width="200" height="280" fill="#160f3a" />
      <circle cx="150" cy="216" r="96" fill="#7c3aed" />
      <path d="M150 120a96 96 0 0 1 0 192 120 120 0 0 0 0-192z" fill="#4c1d95" />
      <path d="M40 40h2v2h-2zM90 26h3v3h-3zM160 60h2v2h-2zM24 120h3v3h-3zM70 170h2v2h-2zM120 84h2v2h-2z" fill="#fff" />
      <g transform="rotate(38 80 110)">
        <path d="M80 60q18 24 18 62H62q0-38 18-62z" fill="#f3f1ff" />
        <path d="M80 60q18 24 18 62H82z" fill="#b9b2e6" />
        <path d="M62 104 46 130h16zM98 104l16 26H98z" fill="#f43f5e" />
        <circle cx="80" cy="96" r="8" fill="#38bdf8" />
        <path d="M70 124h20l-10 34z" fill="#ffd166" />
      </g>
    </>
  );
}

function Racer() {
  return (
    <>
      <rect width="200" height="280" fill="#ff5d8f" />
      <circle cx="100" cy="118" r="56" fill="#ffd166" />
      <path d="M0 150h22v-34h18v20h14v-46h24v60h26v-38h20v24h22v-50h20v28h34V160H0z" fill="#7b2d8b" />
      <rect y="150" width="200" height="130" fill="#241046" />
      <path d="M92 150h16l80 130H12z" fill="#3a1d68" />
      <path d="M98 164h4l2 14h-8zM96 190h8l4 24H92z" fill="#fff" />
      <path d="M62 244l12-24h52l12 24v18H62z" fill="#38e1ff" />
      <path d="M80 226h40l6 14H74z" fill="#0c2a4d" />
      <path d="M66 250h16v6H66zM118 250h16v6h-16z" fill="#f43f5e" />
    </>
  );
}

function Reef() {
  return (
    <>
      <rect width="200" height="280" fill="#0e7490" />
      <path d="M30 0h36l50 280H-20zM110 0h22l70 280h-50z" fill="#22a7c4" opacity="0.5" />
      <path d="M0 214q40-26 80 0t120-10V280H0Z" fill="#0b4a63" />
      <path d="M58 118q38-40 82 0-44 40-82 0zM60 118 34 96v44z" fill="#ffb347" />
      <path d="M58 118h82q-44 40-82 0z" fill="#e8793a" />
      <circle cx="122" cy="112" r="5" fill="#1b1b2f" />
      <path d="M34 280v-50q0-12 8-12t8 12v14h8v-20h8v56zM150 280v-70h10v30h8v-18h10v58z" fill="#f43f5e" />
      <path d="M160 70a7 7 0 1 0 .1 0zM172 44a4 4 0 1 0 .1 0z" fill="#c8f4ff" />
    </>
  );
}

function Forest() {
  return (
    <>
      <rect width="200" height="280" fill="#bfe3c0" />
      <path d="M20 280V120l24-70 24 70v160zM90 280V96l28-82 28 82v184zM160 280V130l22-64 22 64v150z" fill="#6fb58a" />
      <path d="M-10 280V170l30-80 30 80v110zM60 280V190l28-76 28 76v90zM128 280V176l30-84 30 84v104z" fill="#2f7a5f" />
      <path d="M0 246q100-34 200 0v34H0z" fill="#12403b" />
      <path d="M88 246v-26q0-16 14-16t14 16v26z" fill="#e4572e" />
      <path d="M102 204q14 0 14 16v26h-12z" fill="#b63a1b" />
      <path d="M94 216h16v7H94z" fill="#fff4d6" />
    </>
  );
}
