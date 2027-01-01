import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Me } from "../shared/types";
import { BuyingGuide } from "./components/BuyingGuide";
import { ClassicHeader } from "./components/classic/ClassicHeader";
import { Taskbar } from "./components/classic/Taskbar";
import { BottomBar, Footer, Header } from "./components/Header";
import { Notice, type Say } from "./components/ui";
import { api, ApiError, explain } from "./lib/api";
import { CLASSIC } from "./lib/design";
import { useGameShown } from "./lib/gameWindow";
import { INVITE, usePath, useScrollMemory } from "./lib/router";
import { Library } from "./pages/Library";
import { Privacy } from "./pages/Privacy";
import { SharedGroup } from "./pages/SharedGroup";
import { SignIn } from "./pages/SignIn";

/** The parts around every page, which differ between the two designs. */
const Top = CLASSIC ? ClassicHeader : Header;
const Bottom = CLASSIC ? Taskbar : BottomBar;

export function App() {
  const path = usePath();
  useScrollMemory(path);
  const [message, setMessage] = useState<Shown>({ text: "", id: 0 });
  const say = useCallback<Say>((text, action) => setMessage((m) => ({ text, action, id: m.id + 1 })), []);

  useEffect(() => {
    if (!message.text) return;
    const timer = setTimeout(() => setMessage((m) => ({ ...m, text: "" })), message.action ? 10_000 : 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const shared = /^\/shared\/(\w+)$/.exec(path)?.[1];
  return (
    <>
      {path === "/privacy" ? (
        <Frame>
          <Privacy />
        </Frame>
      ) : shared ? (
        <Frame>
          <SharedGroup key={shared} slug={shared} say={say} />
        </Frame>
      ) : (
        <Member path={path} say={say} />
      )}
      <BuyingGuide />
      <Message message={message} onDone={() => setMessage((m) => ({ ...m, text: "" }))} />
    </>
  );
}

interface Shown {
  text: string;
  id: number;
  action?: Parameters<Say>[1];
}

/** While the game window is open, the message has to be inside it to be seen and used. */
function Message({ message, onDone }: { message: Shown; onDone: () => void }) {
  const inWindow = useGameShown() !== null;
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => setHost(inWindow ? document.querySelector("dialog[data-window]") : null), [inWindow, message.id]);
  const box = (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--nav)+72px)] z-50 flex justify-center">
      {message.text && (
        <div className="flex items-center gap-3 rounded-control bg-ink px-4 py-1.5 font-semibold text-page shadow-lg">
          <p className="py-1.5">{message.text}</p>
          {message.action && (
            <button
              className="pointer-events-auto min-h-9 shrink-0 rounded-control px-2 font-bold underline underline-offset-4 touch:min-h-11"
              onClick={() => {
                onDone();
                message.action!.run();
              }}
            >
              {message.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
  return inWindow && host ? createPortal(box, host) : box;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <Top me={null} say={() => {}} path="" />
      <main>{children}</main>
      <Footer />
      {CLASSIC && <GuestBar />}
    </>
  );
}

/** The bottom of the classic window for visitors who are not signed in. */
const GuestBar = () => (
  <>
    <div className="h-(--nav)" />
    <Taskbar me={null} path="" />
  </>
);

function Member({ path, say }: { path: string; say: Say }) {
  const [me, setMe] = useState<Me | null | "loading" | Error>("loading");
  useEffect(() => {
    api.me().then(setMe, (e) => setMe(e instanceof ApiError && e.status === 401 ? null : (e as Error)));
  }, []);

  // New alerts arrive while the page is open: through a notification, or while another tab was in front.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      api.me().then(({ newNotices, newRecommendations }) => {
        setMe((now) => (now && typeof now === "object" && !(now instanceof Error) ? { ...now, newNotices, newRecommendations } : now));
      }, () => {});
    };
    document.addEventListener("visibilitychange", refresh);
    navigator.serviceWorker?.addEventListener("message", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      navigator.serviceWorker?.removeEventListener("message", refresh);
    };
  }, []);

  if (me === "loading") return <div className="min-h-dvh" aria-busy="true" />;
  if (me === null) {
    const page = <SignIn invite={INVITE.exec(path)?.[1]} />;
    if (!CLASSIC) return page;
    return (
      <>
        <ClassicHeader me={null} say={say} path="" />
        {page}
        <GuestBar />
      </>
    );
  }
  if (me instanceof Error) {
    return (
      <Notice
        title="The site could not load"
        action={
          <button className="btn btn-primary" onClick={() => location.reload()}>
            Try again
          </button>
        }
      >
        {explain(me)}
      </Notice>
    );
  }
  return (
    <>
      <Top me={me} say={say} path={path} />
      <Library me={me} path={path} say={say} onMe={(part) => setMe({ ...me, ...part })} />
      {/* The end of a page is not covered by the buttons. */}
      <div className="h-(--nav)" />
      <Bottom me={me} path={path} />
    </>
  );
}
