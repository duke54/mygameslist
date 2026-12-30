import { BellRing, FolderHeart, Gift, LogIn, PiggyBank, Tags, Wallet } from "lucide-react";
import { Footer, Logo } from "../components/Header";
import { AdSpace } from "../components/ui";
import { Covers } from "../components/Covers";
import { Picture } from "../components/Person";
import { useInviter } from "./InvitePage";

const FEATURES = [
  {
    icon: Tags,
    title: "Sort by what matters",
    text: "Order a wishlist by discount, price, review score or release date. Filter it by Steam tags and by custom tags.",
  },
  {
    icon: FolderHeart,
    title: "Build groups with a price",
    text: "Collect games into groups such as a weekend with friends. Each group shows its total price and the current saving.",
  },
  {
    icon: PiggyBank,
    title: "See the money saved",
    text: "Every purchase is kept with its savings, for each game, each group and in total.",
  },
  {
    icon: BellRing,
    title: "Know when a price is good",
    text: "Compare each price with the lowest one on record, and get a message when a whole group is worth buying.",
  },
  {
    icon: Wallet,
    title: "Plan a budget",
    text: "Enter an amount to see the best set of wishlist games it can buy today.",
  },
  {
    icon: Gift,
    title: "Trade recommendations",
    text: "Recommend games to several friends at once, then sort and filter what they send back by who recommended it.",
  },
];

export function SignIn({ invite }: { /** The code of the invitation link that was opened. */ invite?: string }) {
  const found = useInviter(invite);
  const inviter = typeof found === "object" && !(found instanceof Error) ? found : null;
  const failed = new URLSearchParams(location.search).get("sign-in") === "failed";
  return (
    <>
      <main>
        <section className="relative isolate overflow-hidden border-b border-line">
          <Covers />
          <div className="page flex min-h-[min(720px,86dvh)] flex-col">
            <div className="pt-4">
              <Logo />
            </div>
            <div className="my-auto max-w-[560px] py-14">
              <h1 className="text-[clamp(2.1rem,5vw,3.4rem)]">Turn a Steam wishlist into groups worth buying</h1>
              <p className="mt-5 max-w-[46ch] text-lg text-ink/85">
                Sort every wishlisted game, see what a whole group costs today, and open each one on Steam ready to buy.
              </p>
              {inviter && (
                <p className="mt-6 flex items-center gap-3 rounded-card border border-link bg-page/90 p-3 text-lg">
                  <Picture person={inviter} size={44} />
                  <span className="min-w-0 break-words">
                    <strong>{inviter.name}</strong> sent an invitation to share game recommendations. Sign in to accept it.
                  </span>
                </p>
              )}
              {failed && (
                <p role="alert" className="mt-5 rounded-control border border-deal bg-page/90 px-4 py-3">
                  Steam did not confirm the sign-in. Please try again.
                </p>
              )}
              <a href={invite ? `/auth/steam?to=/invite/${invite}` : "/auth/steam"} className="btn btn-primary mt-8 min-h-13 px-6 text-lg">
                <LogIn size={20} aria-hidden />
                Sign in through Steam
              </a>
              <p className="mt-4 max-w-[52ch] text-sm text-ink/80">
                Sign-in happens on Steam. This site receives a Steam ID, public name and picture, never a password, and cannot make purchases.
              </p>
            </div>
          </div>
        </section>
        <section className="page grid gap-8 py-14 sm:grid-cols-2 xl:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon size={30} className="text-link" aria-hidden />
              <h2 className="mt-3 text-xl">{title}</h2>
              <p className="mt-2 max-w-[44ch] text-soft">{text}</p>
            </div>
          ))}
        </section>
        <AdSpace place="banner" />
      </main>
      <Footer />
    </>
  );
}
