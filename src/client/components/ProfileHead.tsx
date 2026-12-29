import type { ReactNode } from "react";
import type { Profile } from "../../shared/types";
import type { Library } from "../lib/useLibrary";
import { COLORS, Picture } from "./Person";
import { Art } from "./ui";

/** The top of a profile: the artwork of the favourite games behind the picture, name and text. */
export function ProfileHead({ profile, library, level: Title = "h1", children }: { profile: Profile; library: Library; level?: "h1" | "h2"; children?: ReactNode }) {
  const art = profile.favorites.flatMap((id) => library.entries.get(id)?.header ?? []);
  return (
    <section className="relative isolate overflow-hidden border-b border-line bg-panel">
      <div aria-hidden className="absolute inset-0 -z-10 flex">
        {art.map((src) => (
          <div key={src} className="h-full flex-1 -skew-x-6 scale-x-110 overflow-hidden border-r-4 border-page">
            <Art src={src} name="" className="size-full" />
          </div>
        ))}
      </div>
      <div className={`absolute inset-0 -z-10 bg-linear-to-tr to-transparent opacity-60 ${COLORS[profile.color].from}`} />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-page via-page/80 to-page/40" />
      <div className="page flex min-h-[220px] flex-wrap items-end gap-x-6 gap-y-4 py-6 sm:min-h-[260px] sm:py-8">
        <Picture person={profile} size={96} className="ring-4 ring-page" />
        <div className="min-w-0 flex-1 basis-64">
          <Title className="break-words text-[clamp(1.8rem,4vw,2.8rem)]">{profile.name}</Title>
          {profile.about && <p className="mt-2 max-w-[60ch] break-words text-lg">{profile.about}</p>}
          {children}
        </div>
      </div>
    </section>
  );
}
