import {
  LIMITS,
  type Achievement,
  type AlertConditions,
  type AlertInfo,
  type Area,
  type AreaKind,
  type AskAnswer,
  type Asks,
  type DynamicGroup,
  type FoundGame,
  type Friend,
  type Game,
  type GameDetails,
  type Group,
  type Labels,
  type Me,
  type MyProfile,
  type NewsPage,
  type PastLows,
  type PriceHistory,
  type Profile,
  type Purchase,
  type QuietHours,
  type Received,
  type Reply,
  type ReviewCounts,
  type ReviewFilter,
  type ReviewOrder,
  type ReviewPage,
  type Sent,
  type ShopPrices,
  type WishlistItem,
} from "../../shared/types";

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

export type Inviter = Pick<Profile, "name" | "picture" | "image" | "color">;
export type ProfileChange = Pick<Profile, "name" | "about" | "picture" | "color" | "favorites">;

export type AreaChange = { title?: string; kind?: AreaKind; percent?: number | null };

function reviewParams({ kind, source, period, languages, minHours, maxHours, deck, quality }: ReviewFilter, more: Record<string, string> = {}) {
  const params = new URLSearchParams({ ...more, kind, source, period, languages: languages.join(",") || "all" });
  if (minHours !== null) params.set("min", String(minHours));
  if (maxHours !== null) params.set("max", String(maxHours));
  if (deck) params.set("deck", "1");
  if (!quality) params.set("quality", "0");
  return params;
}

export const api = {
  me: () => send<Me>("GET", "/api/me"),
  signOut: () => send<void>("POST", "/auth/sign-out"),
  deleteAccount: () => send<void>("DELETE", "/api/account"),
  wishlist: () => send<WishlistItem[]>("GET", "/api/wishlist"),
  tags: () => send<Record<number, string>>("GET", "/api/tags"),
  reviews: (appid: number, order: ReviewOrder, filter: ReviewFilter, cursor: string) => send<ReviewPage>("GET", `/api/reviews/${appid}?${reviewParams(filter, { order, cursor })}`),
  reviewCounts: (appid: number, filter: ReviewFilter) => send<ReviewCounts>("GET", `/api/reviews/${appid}/counts?${reviewParams(filter)}`),
  details: (appid: number) => send<GameDetails>("GET", `/api/games/${appid}/details`),
  news: (appid: number, before: number | null) => send<NewsPage>("GET", `/api/games/${appid}/news${before === null ? "" : `?before=${before}`}`),
  achievements: (appid: number) => send<Achievement[]>("GET", `/api/games/${appid}/achievements`),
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

  async pastLows(appids: number[]) {
    const parts = await Promise.all(
      batches(appids, LIMITS.pricesPerRequest).map((ids) =>
        send<{ prices: Record<number, PastLows>; missing: number[] }>("POST", "/api/prices/lows", { appids: ids }),
      ),
    );
    return {
      prices: Object.assign({}, ...parts.map((p) => p.prices)) as Record<number, PastLows>,
      missing: parts.flatMap((p) => p.missing),
    };
  },
  priceHistory: (appid: number) => send<PriceHistory>("GET", `/api/prices/${appid}/history`),
  shopPrices: (appid: number) => send<ShopPrices | null>("GET", `/api/prices/${appid}/shops`),
  async importPrices(appids: number[]) {
    for (const ids of batches(appids, LIMITS.importsPerRequest)) {
      await send<void>("POST", "/api/prices/import", { appids: ids });
    }
  },

  groups: () => send<Group[]>("GET", "/api/groups"),
  createGroup: (name: string, appids: number[], parent: string | null = null) => send<Group>("POST", "/api/groups", { name, appids, parent }),
  updateGroup: (id: string, change: { name?: string; shared?: boolean; icon?: string | null }) =>
    send<Group>("PATCH", `/api/groups/${id}`, change),
  deleteGroup: (id: string) => send<void>("DELETE", `/api/groups/${id}`),
  /** `move` puts one of the groups inside another one, or at the top level. */
  orderGroups: (ids: string[], move?: { id: string; parent: string | null }) => send<void>("PUT", "/api/groups/order", { ids, move }),
  addToGroup: (id: string, appids: number[]) => send<Group>("POST", `/api/groups/${id}/games`, { appids }),
  removeFromGroup: (id: string, appids: number[]) =>
    send<Group>("DELETE", `/api/groups/${id}/games`, { appids }),

  /** Games gathered before anything is decided. Its alert and its shared link use the calls for groups. */
  collection: () => send<Group>("GET", "/api/collection"),
  collect: (appids: number[]) => send<Group>("POST", "/api/collection/games", { appids }),
  takeOut: (appids: number[]) => send<Group>("DELETE", "/api/collection/games", { appids }),

  dynamicGroups: () => send<DynamicGroup[]>("GET", "/api/dynamic"),
  createDynamic: (name: string, query: string) => send<DynamicGroup>("POST", "/api/dynamic", { name, query }),
  updateDynamic: (id: string, change: { name?: string; query?: string }) => send<DynamicGroup>("PATCH", `/api/dynamic/${id}`, change),
  deleteDynamic: (id: string) => send<void>("DELETE", `/api/dynamic/${id}`),
  orderDynamic: (ids: string[]) => send<void>("PUT", "/api/dynamic/order", { ids }),

  areas: () => send<Area[]>("GET", "/api/areas"),
  createArea: (title: string, kind: AreaKind, percent: number | null) => send<Area>("POST", "/api/areas", { title, kind, percent }),
  updateArea: (id: string, change: AreaChange) => send<Area>("PATCH", `/api/areas/${id}`, change),
  deleteArea: (id: string) => send<void>("DELETE", `/api/areas/${id}`),
  orderAreas: (ids: string[]) => send<void>("PUT", "/api/areas/order", { ids }),
  placeInArea: (id: string, appids: number[]) => send<Area>("POST", `/api/areas/${id}/games`, { appids }),
  removeFromAreas: (appids: number[]) => send<void>("DELETE", "/api/areas/games", { appids }),
  /** In the smallest currency unit. Null returns to the rule of the area. */
  setTargets: (targets: [appid: number, target: number][]) => send<void>("PUT", "/api/areas/targets", { targets }),
  setTarget: (appid: number, target: number | null) => send<void>("PUT", "/api/areas/target", { appid, target }),
  asks: () => send<Asks>("GET", "/api/asks"),
  ask: (appids: number[], friends: string[], note: string) => send<Asks>("POST", "/api/asks", { appids, friends, note }),
  withdrawAsk: (appid: number, friend: string) => send<void>("DELETE", "/api/asks", { appid, friend }),
  answerAsk: (appid: number, friend: string, answer: AskAnswer) => send<void>("PUT", "/api/asks/answer", { appid, friend, answer }),

  setAlert: (id: string, alert: AlertConditions) => send<Group>("PUT", `/api/groups/${id}/alert`, alert),
  removeAlert: (id: string) => send<Group>("DELETE", `/api/groups/${id}/alert`),
  alerts: () => send<AlertInfo>("GET", "/api/alerts"),
  markNoticesSeen: () => send<void>("POST", "/api/alerts/seen"),
  setQuietHours: (quiet: QuietHours) => send<void>("PUT", "/api/alerts/quiet", quiet),
  addDevice: (device: { endpoint: string; p256dh: string; auth: string; timeZone: string }) => send<void>("PUT", "/api/devices", device),
  removeDevice: (endpoint: string) => send<void>("DELETE", "/api/devices", { endpoint }),
  testDevices: () => send<{ sent: number }>("POST", "/api/devices/test"),

  purchases: () => send<Purchase[]>("GET", "/api/purchases"),
  startPurchase: (name: string, appids: number[]) => send<{ id: string | null }>("POST", "/api/purchases", { name, appids }),
  setAdded: (id: string, appids: number[]) => send<void>("PUT", `/api/purchases/${id}/added`, { appids }),
  decidePurchase: (id: string, appid: number, bought: boolean) => send<void>("PATCH", `/api/purchases/${id}`, { appid, bought }),
  setPurchaseWait: (hours: number) => send<void>("PUT", "/api/purchases/wait", { hours }),
  deletePurchase: (id: string) => send<void>("DELETE", `/api/purchases/${id}`),

  labels: () => send<Labels>("GET", "/api/labels"),
  addLabel: (label: string, appids: number[]) => send<Labels>("POST", "/api/labels", { label, appids }),
  /** Takes the tag away from every game. */
  deleteLabel: (label: string) => send<Labels>("DELETE", "/api/labels", { label }),
  renameLabel: (label: string, name: string) => send<Labels>("PATCH", "/api/labels", { label, name }),
  removeLabel: (label: string, appids: number[]) => send<Labels>("DELETE", "/api/labels", { label, appids }),

  saveProfile: (change: ProfileChange) => send<MyProfile>("PUT", "/api/profile", change),
  search: (text: string) => send<FoundGame[]>("GET", `/api/search?${new URLSearchParams({ text })}`),

  invite: () => send<{ code: string }>("GET", "/api/invite"),
  newInvite: () => send<{ code: string }>("POST", "/api/invite"),
  inviter: (code: string) => send<Inviter>("GET", `/api/invites/${encodeURIComponent(code)}`),
  acceptInvite: (code: string) => send<Friend[]>("POST", `/api/invites/${encodeURIComponent(code)}/accept`),
  friends: () => send<Friend[]>("GET", "/api/friends"),
  removeFriend: (id: string) => send<void>("DELETE", `/api/friends/${id}`),

  recommendations: () => send<{ received: Received[]; sent: Sent[] }>("GET", "/api/recommendations"),
  recommend: (appids: number[], friends: string[], note: string) =>
    send<Sent[]>("POST", "/api/recommendations", { appids, friends, note }),
  withdraw: (appid: number, friend: string) => send<void>("DELETE", "/api/recommendations", { appid, friend }),
  reply: (appid: number, reply: Reply | null) => send<void>("PUT", "/api/recommendations/reply", { appid, reply }),
  markSeen: () => send<void>("POST", "/api/recommendations/seen"),
};

export function explain(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "offline";
  return (
    {
      steam_unavailable: "Steam is not answering at the moment. Please try again shortly.",
      not_found: "Steam has no page for this game in the chosen country.",
      signed_out: "The session has ended. Please sign in again.",
      groups_changed: "The folders were changed on another device. Reload the page to see them.",
      too_many_groups: `The limit of ${LIMITS.groups} folders has been reached.`,
      name_taken: "Another folder has this name already. Every folder needs a name of its own.",
      title_taken: "Another intention has this title already.",
      too_many_areas: `The limit of ${LIMITS.areas} intentions has been reached.`,
      areas_full: `All intentions together can hold up to ${LIMITS.areaGames} games.`,
      areas_changed: "The intentions were changed on another device. Reload the page to see them.",
      too_deep: `Folders can lie inside each other up to ${LIMITS.groupLevels} levels deep, and not inside themselves.`,
      too_many_dynamic: `The limit of ${LIMITS.dynamicGroups} dynamic lists has been reached.`,
      shops_busy: "The price service has been asked too often. Please try again in a few minutes.",
      shops_unavailable: "The price service is not answering at the moment. Please try again shortly.",
      collection_full: `The Collection can hold up to ${LIMITS.gamesPerGroup} games.`,
      group_full: `A folder can hold up to ${LIMITS.gamesPerGroup} games.`,
      own_invite: "This is the invitation link of the account that is signed in. It works for other people.",
      too_many_friends: `One of the two accounts already has ${LIMITS.friends} friends, which is the limit.`,
      offline: "The connection failed. Please check the network and try again.",
    }[code] ?? "Something went wrong. Please try again."
  );
}
