import { LIMITS, type Game, type Group, type Labels, type Me, type PriceSince, type ReviewKind, type ReviewOrder, type ReviewPage, type WishlistItem } from "../../shared/types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const { error = "server_error" } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, error);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

function batches<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size),
  );
}

export const api = {
  me: () => send<Me>("GET", "/api/me"),
  signOut: () => send<void>("POST", "/auth/sign-out"),
  deleteAccount: () => send<void>("DELETE", "/api/account"),
  wishlist: () => send<WishlistItem[]>("GET", "/api/wishlist"),
  tags: () => send<Record<number, string>>("GET", "/api/tags"),
  reviews: (appid: number, order: ReviewOrder, kind: ReviewKind, cursor: string) =>
    send<ReviewPage>("GET", `/api/reviews/${appid}?${new URLSearchParams({ order, kind, cursor })}`),
  shared: (slug: string) =>
    send<{ name: string; country: string; games: Game[] }>("GET", `/api/shared/${encodeURIComponent(slug)}`),

  /** Loads games a batch at a time, three batches at once, and hands over each batch as it arrives. */
  async games(appids: number[], onBatch: (games: Game[]) => void) {
    const queue = batches(appids, LIMITS.gamesPerRequest);
    const work = async () => {
      for (let ids = queue.shift(); ids; ids = queue.shift()) {
        onBatch(await send<Game[]>("GET", `/api/games?ids=${ids.join()}`));
      }
    };
    await Promise.all([work(), work(), work()]);
  },

  async pricesSince(appids: number[], since: number) {
    const parts = await Promise.all(
      batches(appids, LIMITS.pricesPerRequest).map((ids) =>
        send<{ prices: Record<number, PriceSince>; missing: number[] }>("POST", "/api/prices/since", {
          appids: ids,
          since,
        }),
      ),
    );
    return {
      prices: Object.assign({}, ...parts.map((p) => p.prices)) as Record<number, PriceSince>,
      missing: parts.flatMap((p) => p.missing),
    };
  },
  async importPrices(appids: number[]) {
    for (const ids of batches(appids, LIMITS.importsPerRequest)) {
      await send<void>("POST", "/api/prices/import", { appids: ids });
    }
  },

  groups: () => send<Group[]>("GET", "/api/groups"),
  createGroup: (name: string, appids: number[]) => send<Group>("POST", "/api/groups", { name, appids }),
  updateGroup: (id: string, change: { name?: string; shared?: boolean }) =>
    send<Group>("PATCH", `/api/groups/${id}`, change),
  deleteGroup: (id: string) => send<void>("DELETE", `/api/groups/${id}`),
  addToGroup: (id: string, appids: number[]) => send<Group>("POST", `/api/groups/${id}/games`, { appids }),
  removeFromGroup: (id: string, appids: number[]) =>
    send<Group>("DELETE", `/api/groups/${id}/games`, { appids }),

  labels: () => send<Labels>("GET", "/api/labels"),
  addLabel: (label: string, appids: number[]) => send<Labels>("POST", "/api/labels", { label, appids }),
  removeLabel: (label: string, appids: number[]) => send<Labels>("DELETE", "/api/labels", { label, appids }),
};

export function explain(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "offline";
  return (
    {
      steam_unavailable: "Steam is not answering at the moment. Please try again shortly.",
      signed_out: "The session has ended. Please sign in again.",
      too_many_groups: `The limit of ${LIMITS.groups} groups has been reached.`,
      group_full: `A group can hold up to ${LIMITS.gamesPerGroup} games.`,
      offline: "The connection failed. Please check the network and try again.",
    }[code] ?? "Something went wrong. Please try again."
  );
}
