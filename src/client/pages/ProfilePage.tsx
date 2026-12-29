import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Save, X } from "lucide-react";
import { LIMITS, PROFILE_COLORS, PROFILE_PICTURES, type Me, type MyProfile, type ProfilePicture } from "../../shared/types";
import { GameSearch } from "../components/GameSearch";
import { COLORS, Picture, PICTURES } from "../components/Person";
import { ProfileHead } from "../components/ProfileHead";
import { Art } from "../components/ui";
import { api, explain } from "../lib/api";
import type { Library } from "../lib/useLibrary";

/** The signed-in person's own profile, with a preview that follows every change. */
export function ProfilePage({ library, me, onSaved, say }: { library: Library; me: Me; onSaved: (profile: MyProfile) => void; say: (message: string) => void }) {
  const { entries, load } = library;
  const [draft, setDraft] = useState(me.profile);
  const [busy, setBusy] = useState(false);
  const change = (part: Partial<MyProfile>) => setDraft((d) => ({ ...d, ...part }));
  const { favorites } = draft;
  useEffect(() => load(favorites), [load, favorites]);

  const pictureLook = (picture: ProfilePicture) => ({ picture, color: draft.color, image: picture === "steam" ? draft.steamImage : null });
  const move = (index: number, by: number) => {
    const list = [...favorites];
    [list[index], list[index + by]] = [list[index + by]!, list[index]!];
    change({ favorites: list });
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { name, about, picture, color } = draft;
      const saved = await api.saveProfile({ name, about: about.trim(), picture, color, favorites });
      onSaved(saved);
      setDraft(saved);
      say("Profile saved.");
    } catch (error) {
      say(explain(error));
    }
    setBusy(false);
  };
  const option = "flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-card border-2 p-1.5 has-checked:border-link has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-link border-transparent";

  return (
    <main>
      <ProfileHead profile={{ ...draft, name: draft.name.trim() || "New player", image: pictureLook(draft.picture).image }} library={library} level="h2">
        <p className="mt-2 text-sm text-soft">Preview of what friends see</p>
      </ProfileHead>
      <form onSubmit={save} className="page grid max-w-[1100px]! grid-cols-[minmax(0,1fr)] items-start gap-6 py-8 lg:grid-cols-2">
        <h1 className="text-3xl lg:col-span-2">Edit profile</h1>
        <div className="panel grid grid-cols-[minmax(0,1fr)] gap-5 p-4">
          <div>
            <label className="label" htmlFor="profile-name">
              Name
            </label>
            <input id="profile-name" className="field" required maxLength={LIMITS.playerName} value={draft.name} onChange={(e) => change({ name: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="profile-about">
              About
            </label>
            <textarea id="profile-about" className="field min-h-24 py-2" maxLength={LIMITS.aboutLength} value={draft.about} onChange={(e) => change({ about: e.target.value })} placeholder="Favourite genres, platforms or times to play" />
            <p className="mt-1 text-right text-sm text-soft">
              {draft.about.length} of {LIMITS.aboutLength}
            </p>
          </div>
          <fieldset>
            <legend className="label">Picture</legend>
            <div className="flex flex-wrap gap-1">
              {PROFILE_PICTURES.filter((p) => p !== "steam" || draft.steamImage).map((picture) => {
                const label = picture === "steam" ? "Steam picture" : PICTURES[picture].label;
                return (
                  <label key={picture} className={option} title={label}>
                    <input type="radio" name="picture" className="sr-only" checked={draft.picture === picture} onChange={() => change({ picture })} />
                    <Picture person={pictureLook(picture)} size={44} />
                    <span className="sr-only">{label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">Colour</legend>
            <div className="flex flex-wrap gap-1">
              {PROFILE_COLORS.map((color) => (
                <label key={color} className={option} title={COLORS[color].label}>
                  <input type="radio" name="color" className="sr-only" checked={draft.color === color} onChange={() => change({ color })} />
                  <span aria-hidden className={`size-8 rounded-full ${COLORS[color].fill}`} />
                  <span className="sr-only">{COLORS[color].label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="panel grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
          <h2 className="text-xl">Favourite games</h2>
          {favorites.length > 0 && (
            <ol className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {favorites.map((id, i) => {
                const name = entries.get(id)?.name ?? `Game ${id}`;
                return (
                  <li key={id} className="flex items-center gap-2 rounded-control border border-line bg-raised p-1.5">
                    <Art src={entries.get(id)?.header ?? null} name="" className="aspect-[460/215] w-[76px] shrink-0 rounded-control max-[430px]:hidden" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                    <span className="flex shrink-0">
                      <button type="button" className="btn btn-quiet btn-icon btn-small" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${name} earlier`} title="Earlier">
                        <ArrowUp size={16} aria-hidden />
                      </button>
                      <button type="button" className="btn btn-quiet btn-icon btn-small" disabled={i === favorites.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${name} later`} title="Later">
                        <ArrowDown size={16} aria-hidden />
                      </button>
                      <button type="button" className="btn btn-quiet btn-icon btn-small" onClick={() => change({ favorites: favorites.filter((f) => f !== id) })} aria-label={`Remove ${name}`} title="Remove">
                        <X size={16} aria-hidden />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {favorites.length < LIMITS.favorites ? (
            <GameSearch label={`Add up to ${LIMITS.favorites} games`} taken={favorites} onPick={(game) => change({ favorites: [...favorites, game.appid] })} />
          ) : (
            <p className="text-sm text-soft">All {LIMITS.favorites} places are filled. Remove a game to add another.</p>
          )}
        </div>
        <div className="lg:col-span-2">
          <p className="mb-4 text-soft">
            Friends see everything on this page. Anyone who has the invitation link sees the name and picture. The Steam ID is never shown.
          </p>
          <button className="btn btn-primary min-h-13 px-8 text-lg max-sm:w-full" disabled={busy || !draft.name.trim()}>
            <Save size={20} aria-hidden />
            Save profile
          </button>
        </div>
      </form>
    </main>
  );
}
