import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LIMITS, type AlertConditions, type Area, type AskAnswer, type Asks, type AreaKind, type DynamicGroup, type Friend, type Game, type Group, type Labels, type Me, type PastLows, type Purchase, type Received, type Reply, type Sent, type WishlistItem } from "../../shared/types";
import type { Say } from "../components/ui";
import { api, ApiError, explain, type AreaChange } from "./api";
import { branch } from "../../shared/tree";
import { dropGroup, groupOfGames, moveGames, placeGroup, placesOf, whereAre, type FolderId } from "./folders";
import { areaOfGames, placedGames, placeInArea } from "./intentions";
import { byGame, dynamicPool, filterEntries, toEntries, type Entry } from "./games";
import { formatLike, percentOff } from "../../shared/money";
import { confirmedSince, PURCHASES_CHANGED, savingOf } from "./purchases";
import { navigate } from "./router";
import { checkGap, keepRefreshHours, openPurchase, readRefreshHours } from "./refresh";
import { readView } from "./view";
import { nextVisit, readVisit, VISIT, type Visit } from "./visits";

/** Where the browser kept the Collection before it became part of the account. */
const OLD_COLLECTION = "collection";

function oldCollection(): number[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(OLD_COLLECTION) ?? "[]");
    return Array.isArray(list) ? list.filter((id) => Number.isSafeInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
}

/** Reads the Collection. One that this browser still keeps moves into the account. */
async function loadCollection(): Promise<Group> {
  const old = oldCollection();
  const saved = old.length ? await api.collect(old).catch(() => null) : null;
  if (saved) localStorage.removeItem(OLD_COLLECTION);
  return saved ?? api.collection();
}

const NO_COLLECTION: Group = { id: "", parent: null, name: "Collection", shareSlug: null, appids: [], alert: null, icon: null };

/** Until when confirmed purchases were announced on this device, in Unix seconds. */
const ANNOUNCED = "purchases-announced";
/** Steam is asked about waiting games at most this often without a click, in milliseconds. */
const RECHECK_AFTER = 60_000;

type Status = "loading" | "ready" | "failed";

/** Loads everything the signed-in pages need and keeps it in step with the server. */
export function useLibrary(me: Me, say: Say) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [games, setGames] = useState<Map<number, Game>>(new Map());
  const [expected, setExpected] = useState(0);
  const [settled, setSettled] = useState(false);
  const [tagNames, setTagNames] = useState<Record<number, string>>({});
  const [groups, setGroups] = useState<Group[]>([]);
  const [dynamicGroups, setDynamicGroups] = useState<DynamicGroup[]>([]);
  const [labels, setLabels] = useState<Labels>({});
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const checkedAt = useRef(0);
  /** The last check that Steam answered, in Unix seconds. */
  const [checkedOnce, setCheckedOnce] = useState(0);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [received, setReceived] = useState<Received[]>([]);
  const [sent, setSent] = useState<Sent[]>([]);
  const [collection, setCollection] = useState(NO_COLLECTION);
  const [areas, setAreas] = useState<Area[]>([]);
  const [asks, setAsks] = useState<Asks>({ received: [], sent: [] });
  const requested = useRef(new Set<number>());
  const [lows, setLows] = useState<Record<number, PastLows>>({});
  const [importing, setImporting] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [refreshHours, setRefreshHours] = useState(readRefreshHours);
  const [purchaseWait, setPurchaseWait] = useState(me.purchaseWait);
  /** When Steam was last read, in Unix seconds. */
  const [readAt, setReadAt] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus("loading");
    setSettled(false);
    (async () => {
      const [items, groupList, dynamicList, labelMap, friendList, recommendations, areaList, askList, gathered] = await Promise.all([
        api.wishlist(),
        api.groups(),
        api.dynamicGroups(),
        api.labels(),
        api.friends(),
        api.recommendations(),
        api.areas(),
        api.asks(),
        loadCollection(),
      ]);
      if (!current) return;
      setWishlist(items);
      setGroups(groupList);
      setDynamicGroups(dynamicList);
      setLabels(labelMap);
      setFriends(friendList);
      setReceived(recommendations.received);
      setSent(recommendations.sent);
      setAreas(areaList);
      setAsks(askList);
      setCollection(gathered);
      const others = [...recommendations.received, ...recommendations.sent, ...askList.received, ...askList.sent, ...areaList.flatMap((a) => a.games)];
      const ids = [...new Set([...items.map((i) => i.appid), ...groupList.flatMap((g) => g.appids), ...gathered.appids, ...others.map((r) => r.appid)])];
      requested.current = new Set(ids);
      setExpected(ids.length);
      setStatus("ready");
      // Tag names are a refinement. The list still works if they fail to load.
      api.tags().then((names) => current && setTagNames(names), () => {});
      await api.games(ids, (batch) => {
        if (current) setGames((map) => new Map([...map, ...batch.map((g) => [g.appid, g] as const)]));
      });
      if (!current) return;
      setReadAt(unixNow());
      setSettled(true);
    })().catch((e) => {
      if (!current) return;
      setError(explain(e));
      setStatus("failed");
    });
    return () => {
      current = false;
    };
  }, [attempt]);

  // The prices of this visit are kept, so that the next one can tell which have fallen.
  useEffect(() => {
    if (!settled) return;
    const prices = Object.fromEntries([...games.values()].flatMap((g) => (g.price && !g.isFree ? [[g.appid, g.price.final]] : [])));
    const next = nextVisit(readVisit(), `${me.steamId} ${me.country}`, prices, unixNow());
    localStorage.setItem(VISIT, JSON.stringify(next));
    setVisit(next);
  }, [settled, games, me.steamId, me.country]);

  // Lowest prices are read once all games are in, because loading them also records today's prices.
  useEffect(() => {
    if (!settled) return;
    let current = true;
    const ids = [...games.values()].filter((g) => g.price).map((g) => g.appid);
    (async () => {
      const first = await api.pastLows(ids);
      if (!current) return;
      setLows(first.prices);
      if (!me.canImportPrices || first.missing.length === 0) return;
      setImporting(true);
      await api.importPrices(first.missing);
      const second = await api.pastLows(ids);
      if (current) setLows(second.prices);
    })()
      .catch((e) => current && say(`Past prices could not be loaded. ${explain(e)}`))
      .finally(() => current && setImporting(false));
    return () => {
      current = false;
    };
  }, [settled, games, me.canImportPrices, say]);

  const recs = useMemo(() => byGame(received, friends), [received, friends]);
  const areaOf = useMemo(() => areaOfGames(areas), [areas]);
  const held = useMemo(() => new Set(collection.appids), [collection.appids]);
  const entries = useMemo(() => toEntries(games, wishlist, labels, lows, recs, areaOf, held), [games, wishlist, labels, lows, recs, areaOf, held]);
  const folders = useMemo(() => groupOfGames(groups), [groups]);
  const places = useMemo(() => placesOf(groups), [groups]);
  /** The games of each group, with those of the groups inside it. */
  const branches = useMemo(() => new Map(groups.map((g) => [g.id, branch(groups, g.id).flatMap((b) => b.appids.flatMap((id) => entries.get(id) ?? []))])), [groups, entries]);
  /** The games of each dynamic group, worked out again whenever anything about them changes. */
  const dynamicGames = useMemo(() => {
    const all = [...entries.values()];
    return new Map<string, Entry[]>(
      dynamicGroups.map((g) => {
        const { filters, period } = readView(g.query);
        return [g.id, filterEntries(dynamicPool(all, filters, places), filters, places, period)];
      }),
    );
  }, [entries, dynamicGroups, places]);
  const latestEntries = useRef(entries);
  useEffect(() => {
    latestEntries.current = entries;
  }, [entries]);
  const onWishlist = useMemo(() => wishlist.filter((i) => !folders.has(i.appid)).length, [wishlist, folders]);
  const latestGroups = useRef(groups);
  useEffect(() => {
    latestGroups.current = groups;
  }, [groups]);
  const latestCollection = useRef(collection);
  useEffect(() => {
    latestCollection.current = collection;
  }, [collection]);
  const latestAreas = useRef(areas);
  useEffect(() => {
    latestAreas.current = areas;
  }, [areas]);
  /** The last change to the contents of groups. Each waits for the one before, so that they arrive in order. */
  const lastMove = useRef<Promise<unknown>>(Promise.resolve());

  const money = useMemo(() => moneyFormatter(games.values()), [games]);
  /** The games of each area, with what each one waits for. */
  const placed = useMemo(() => new Map(areas.map((a) => [a.id, placedGames(a, { entries, sent: asks.sent, friends, money })])), [areas, entries, asks.sent, friends, money]);

  /** Runs a change, reports a failure, and returns null if it failed. */
  const attemptChange = useCallback(
    async <T>(change: Promise<T>): Promise<T | null> => {
      try {
        return await change;
      } catch (e) {
        say(explain(e));
        return null;
      }
    },
    [say],
  );

  /** Loads games that are not in the list yet, such as a friend's favourites. They appear in `entries`. */
  const load = useCallback((appids: number[]) => {
    const ids = appids.filter((id) => !requested.current.has(id));
    if (ids.length === 0) return;
    ids.forEach((id) => requested.current.add(id));
    api
      .games(ids, (batch) => setGames((map) => new Map([...map, ...batch.map((g) => [g.appid, g] as const)])))
      .catch(() => ids.forEach((id) => requested.current.delete(id)));
  }, []);

  /** Puts games into the Collection or takes them out. The change shows at once, and is taken back if it fails. */
  const gather = useCallback(
    async (appids: number[], into: boolean) => {
      const change = (c: Group): Group => {
        const rest = c.appids.filter((id) => !appids.includes(id));
        return { ...c, appids: into ? [...c.appids, ...appids.filter((id) => !c.appids.includes(id))] : rest };
      };
      setCollection(change);
      const job = lastMove.current.then(() => (into ? api.collect(appids) : api.takeOut(appids)).then(() => true));
      lastMove.current = job.catch(() => {});
      const done = await attemptChange(job);
      if (!done) {
        const saved = await api.collection().catch(() => null);
        setCollection((c) => saved ?? { ...c, appids: into ? c.appids.filter((id) => !appids.includes(id)) : [...new Set([...c.appids, ...appids])] });
      }
      return done;
    },
    [attemptChange],
  );

  /** Reads the history, and tells the person about purchases that were confirmed since the last time. */
  const readPurchases = useCallback(async () => {
    const list = await api.purchases();
    setPurchases(list);
    const now = Math.floor(Date.now() / 1000);
    const news = confirmedSince(list, Number(localStorage.getItem(ANNOUNCED)) || now - 60);
    localStorage.setItem(ANNOUNCED, String(Math.max(now, ...news.map((g) => g.decided!))));
    if (news.length === 0) return;
    // Acquired games have reached their goal, so they leave the Collection, the intentions and the groups that planned them.
    const bought = new Set(news.map((g) => g.appid));
    const gathered = latestCollection.current.appids.filter((id) => bought.has(id));
    if (gathered.length) await gather(gathered, false);
    const intended = latestAreas.current.flatMap((a) => a.games.flatMap((g) => (bought.has(g.appid) ? g.appid : [])));
    if (intended.length && (await attemptChange(api.removeFromAreas(intended).then(() => true)))) setAreas((list) => placeInArea(list, intended, null, 0, () => null));
    const from = whereAre(latestGroups.current, [...bought]);
    from.delete(null);
    for (const [group, ids] of from) if (!(await attemptChange(api.removeFromGroup(group!, ids)))) return;
    setGroups((list) => moveGames(list, [...bought], null));
    const { games: count, saved, paid, regular, money: write } = savingOf(news);
    const names = count === 1 ? news[0]!.name : `${count} games`;
    say(saved > 0 ? `${names} acquired. ${write(saved)} saved, ${percentOff(regular, paid)}% off.` : `${names} acquired.`, { label: "See savings", run: () => navigate("/savings") });
  }, [say, attemptChange, gather]);

  /** The server compares waiting purchases with Steam whenever the wishlist is read. */
  const checkPurchases = useCallback(async () => {
    checkedAt.current = Date.now();
    const items = await api.wishlist();
    setCheckedOnce(unixNow());
    // A wishlist that suddenly looks empty has become private.
    if (items.length > 0) {
      setWishlist(items);
      load(items.map((i) => i.appid));
    }
    await readPurchases();
  }, [load, readPurchases]);

  /** Reads the wishlist and every price again, without disturbing the page. */
  const refresh = useCallback(async () => {
    setReadAt(unixNow());
    await checkPurchases();
    const fresh: Game[] = [];
    await api.games([...requested.current], (batch) => fresh.push(...batch));
    setGames((map) => new Map([...map, ...fresh.map((g) => [g.appid, g] as const)]));
  }, [checkPurchases]);

  // Looks once a minute whether something is due. A computer that slept catches up this way.
  useEffect(() => {
    if (!settled) return;
    const timer = setInterval(() => {
      const now = unixNow();
      const started = openPurchase(purchases, now);
      // The person may be paying on Steam, so purchases are checked in the background too.
      if (started !== null && now - checkedAt.current / 1000 >= checkGap(now - started)) void checkPurchases().catch(() => {});
      else if (refreshHours && document.visibilityState === "visible" && now - readAt >= refreshHours * 3600) void refresh().catch(() => {});
    }, 60_000);
    return () => clearInterval(timer);
  }, [settled, purchases, refreshHours, readAt, checkPurchases, refresh]);

  useEffect(() => {
    if (status !== "ready") return;
    const read = () => void readPurchases().catch(() => {});
    read();
    window.addEventListener(PURCHASES_CHANGED, read);
    return () => window.removeEventListener(PURCHASES_CHANGED, read);
  }, [status, readPurchases]);

  // A purchase ends on Steam, so the return to this page is the moment to look.
  const waiting = openPurchase(purchases, unixNow()) !== null;
  useEffect(() => {
    if (!waiting) return;
    const look = () => {
      if (document.visibilityState === "visible" && Date.now() - checkedAt.current > RECHECK_AFTER) void checkPurchases().catch(() => {});
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [waiting, checkPurchases]);

  const actions = useMemo(() => {
    /** A changed group, which may be the Collection. */
    const replace = (group: Group) => {
      if (group.id === latestCollection.current.id) setCollection(group);
      else setGroups((list) => list.map((g) => (g.id === group.id ? group : g)));
    };
    const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
      const job = lastMove.current.then(work);
      lastMove.current = job.catch(() => {});
      return job;
    };
    /** A decision about games ends their time in the Collection. */
    const decided = async (appids: number[]) => {
      const gathered = latestCollection.current.appids.filter((id) => appids.includes(id));
      if (gathered.length) await gather(gathered, false);
    };
    const tooMany = () => {
      say(explain(new ApiError(409, "group_full")));
      return null;
    };
    return {
      collect: (appids: number[]) => gather(appids, true),
      takeOut: (appids: number[]) => gather(appids, false),
      /** Puts a group inside another, or into another order. Shows at once, and is taken back if it could not be saved. */
      async placeGroup(id: string, parent: string | null, before: string | null) {
        const old = latestGroups.current;
        const next = placeGroup(old, id, parent, before);
        const same = old.find((g) => g.id === id)?.parent === parent;
        setGroups((list) => placeGroup(list, id, parent, before));
        const done = await attemptChange(inTurn(() => api.orderGroups(next.map((g) => g.id), same ? undefined : { id, parent }).then(() => true)));
        if (!done) setGroups((list) => inOrder(list, old.map((g) => g.id)).map((g) => (g.id === id ? { ...g, parent: old.find((o) => o.id === id)!.parent } : g)));
        return done;
      },
      /** `before` is the order to go back to if the new one could not be saved. */
      async orderDynamic(ids: string[], before: string[]) {
        setDynamicGroups((list) => inOrder(list, ids));
        if (!(await attemptChange(inTurn(() => api.orderDynamic(ids).then(() => true))))) setDynamicGroups((list) => inOrder(list, before));
      },
      async createDynamic(name: string, query: string) {
        const group = await attemptChange(api.createDynamic(name, query));
        if (group) setDynamicGroups((list) => [...list, group]);
        return group;
      },
      async updateDynamic(id: string, change: { name?: string; query?: string }) {
        const group = await attemptChange(api.updateDynamic(id, change));
        if (group) setDynamicGroups((list) => list.map((g) => (g.id === id ? group : g)));
        return group;
      },
      async deleteDynamic(id: string) {
        const done = await attemptChange(api.deleteDynamic(id).then(() => true));
        if (done) setDynamicGroups((list) => list.filter((g) => g.id !== id));
        return done;
      },
      /** The games leave the groups that they are in now, and the Collection. */
      async createGroup(name: string, appids: number[], parent: string | null = null) {
        if (appids.length > LIMITS.gamesPerGroup) return tooMany();
        const group = await attemptChange(inTurn(() => api.createGroup(name, appids, parent)));
        if (group) setGroups((list) => [...moveGames(list, appids, null), group]);
        if (group) await decided(appids);
        return group;
      },
      /** Moves games to a group or the wishlist, and out of the Collection. The change shows at once, and is taken back if it fails. */
      async moveGames(appids: number[], to: FolderId) {
        const places = whereAre(latestGroups.current, appids);
        places.delete(to);
        const moving = [...places.values()].flat();
        const target = latestGroups.current.find((g) => g.id === to);
        if (to !== null && (target?.appids.length ?? 0) + moving.length > LIMITS.gamesPerGroup) return tooMany();
        setGroups((list) => moveGames(list, moving, to));
        const done = await attemptChange(
          inTurn(async () => {
            if (to !== null) await api.addToGroup(to, moving);
            else for (const [from, ids] of places) await api.removeFromGroup(from!, ids);
            return true;
          }),
        );
        if (!done) {
          const saved = await api.groups().catch(() => null);
          setGroups((list) => saved ?? [...places].reduce((all, [from, ids]) => moveGames(all, ids, from), list));
        } else await decided(appids);
        return done;
      },
      /** Gives games an intention, which takes them out of the Collection, or none. Their groups and tags stay. The change shows at once, and is taken back if it fails. */
      async placeInArea(appids: number[], to: string | null) {
        const old = latestAreas.current;
        const known = new Map(latestEntries.current);
        setAreas((list) => placeInArea(list, appids, to, unixNow(), (id) => known.get(id)?.price?.final ?? null));
        const done = await attemptChange(inTurn(async () => (to === null ? api.removeFromAreas(appids).then(() => null) : api.placeInArea(to, appids)).then((area) => ({ area }))));
        // The server knows the prices for certain.
        if (!done) setAreas((await api.areas().catch(() => null)) ?? old);
        else if (done.area) {
          setAreas((list) => list.map((a) => (a.id === to ? { ...done.area!, title: a.title } : a)));
          await decided(appids);
        }
        return done && true;
      },
      async createArea(title: string, kind: AreaKind, percent: number | null) {
        const area = await attemptChange(api.createArea(title, kind, percent));
        if (area) setAreas((list) => [...list, area]);
        return area;
      },
      async updateArea(id: string, change: AreaChange) {
        const area = await attemptChange(api.updateArea(id, change));
        if (area) setAreas((list) => list.map((a) => (a.id === id ? area : a)));
        return area;
      },
      async deleteArea(id: string) {
        const done = await attemptChange(api.deleteArea(id).then(() => true));
        if (done) setAreas((list) => list.filter((a) => a.id !== id));
        return done;
      },
      async orderAreas(ids: string[]) {
        const before = latestAreas.current.map((a) => a.id);
        setAreas((list) => inOrder(list, ids));
        if (!(await attemptChange(inTurn(() => api.orderAreas(ids).then(() => true))))) setAreas((list) => inOrder(list, before));
      },
      async setTarget(appid: number, target: number | null) {
        const done = await attemptChange(api.setTarget(appid, target).then(() => true));
        if (done) setAreas((list) => list.map((a) => (a.games.some((g) => g.appid === appid) ? { ...a, games: a.games.map((g) => (g.appid === appid ? { ...g, target } : g)) } : a)));
        return done;
      },
      /** The prices that several games wait for. */
      async setTargets(targets: [appid: number, target: number][]) {
        const wanted = new Map(targets);
        const done = await attemptChange(api.setTargets(targets).then(() => true));
        if (done) setAreas((list) => list.map((a) => ({ ...a, games: a.games.map((g) => ({ ...g, target: wanted.get(g.appid) ?? g.target })) })));
        return done;
      },
      async ask(appids: number[], to: string[], note: string) {
        const list = await attemptChange(api.ask(appids, to, note));
        if (list) setAsks(list);
        return list;
      },
      async withdrawAsk(appid: number, friend: string) {
        const done = await attemptChange(api.withdrawAsk(appid, friend).then(() => true));
        if (done) setAsks((all) => ({ ...all, sent: all.sent.filter((s) => s.appid !== appid || s.friend !== friend) }));
        return done;
      },
      async answerAsk(appid: number, friend: string, answer: AskAnswer) {
        const done = await attemptChange(api.answerAsk(appid, friend, answer).then(() => true));
        if (done) setAsks((all) => ({ ...all, received: all.received.map((r) => (r.appid === appid && r.friend === friend ? { ...r, answer } : r)) }));
        return done;
      },
      async updateGroup(id: string, change: { name?: string; shared?: boolean; icon?: string | null }) {
        const group = await attemptChange(api.updateGroup(id, change));
        if (group) replace(group);
        return group;
      },
      /** Without conditions, the alert is turned off. */
      async setAlert(id: string, alert: AlertConditions | null) {
        const group = await attemptChange(alert ? api.setAlert(id, alert) : api.removeAlert(id));
        if (group) replace(group);
        return group;
      },
      async deleteGroup(id: string) {
        const done = await attemptChange(inTurn(() => api.deleteGroup(id).then(() => true)));
        if (done) setGroups((list) => dropGroup(list, id));
        return done;
      },
      /** Takes back a group that was made by dropping games, unless it has been filled or opened since. */
      async deleteIfUnused(id: string) {
        const group = latestGroups.current.find((g) => g.id === id);
        if (group?.appids.length === 0 && location.pathname !== `/folders/${id}`) await this.deleteGroup(id);
      },
      /** Asks Steam again. Returns null if that failed. */
      checkPurchases: () => attemptChange(checkPurchases().then(() => true)),
      async decidePurchase(id: string, appids: number[], bought: boolean) {
        const done = await attemptChange(Promise.all(appids.map((appid) => api.decidePurchase(id, appid, bought))));
        if (done) await attemptChange(readPurchases());
        return done;
      },
      async deletePurchase(id: string) {
        const done = await attemptChange(api.deletePurchase(id).then(() => true));
        if (done) setPurchases((list) => list.filter((p) => p.id !== id));
        return done;
      },
      async addLabel(label: string, appids: number[]) {
        const map = await attemptChange(api.addLabel(label, appids));
        if (map) setLabels(map);
        return map;
      },
      async removeLabel(label: string, appids: number[]) {
        const map = await attemptChange(api.removeLabel(label, appids));
        if (map) setLabels(map);
        return map;
      },
      /** Takes the tag away from every game. */
      async deleteLabel(label: string) {
        const map = await attemptChange(api.deleteLabel(label));
        if (map) setLabels(map);
        return map;
      },
      /** An existing tag of the new name takes the games in. */
      async renameLabel(label: string, name: string) {
        const map = await attemptChange(api.renameLabel(label, name));
        if (map) setLabels(map);
        return map;
      },
      setRefreshHours(hours: number) {
        keepRefreshHours(hours);
        setRefreshHours(hours);
      },
      async setPurchaseWait(hours: number) {
        const done = await attemptChange(api.setPurchaseWait(hours).then(() => true));
        if (done) setPurchaseWait(hours);
        return done;
      },
      async acceptInvite(code: string) {
        const list = await attemptChange(api.acceptInvite(code));
        if (list) setFriends(list);
        return list;
      },
      async removeFriend(id: string) {
        const done = await attemptChange(api.removeFriend(id).then(() => true));
        if (done) {
          setFriends((list) => list.filter((f) => f.id !== id));
          setReceived((list) => list.filter((r) => r.from !== id));
          setSent((list) => list.filter((r) => r.to !== id));
          setAsks((all) => ({ received: all.received.filter((r) => r.friend !== id), sent: all.sent.filter((r) => r.friend !== id) }));
        }
        return done;
      },
      async recommend(appids: number[], to: string[], note: string) {
        const list = await attemptChange(api.recommend(appids, to, note));
        if (!list) return null;
        setSent(list);
        load(appids);
        const arrived = new Set(list.map((r) => `${r.to} ${r.appid}`));
        return { complete: to.every((friend) => appids.every((appid) => arrived.has(`${friend} ${appid}`))) };
      },
      async withdraw(appid: number, friend: string) {
        const done = await attemptChange(api.withdraw(appid, friend).then(() => true));
        if (done) setSent((list) => list.filter((r) => r.appid !== appid || r.to !== friend));
        return done;
      },
      async reply(appid: number, reply: Reply | null) {
        const done = await attemptChange(api.reply(appid, reply).then(() => true));
        if (done) setReceived((list) => list.map((r) => (r.appid === appid ? { ...r, reply } : r)));
        return done;
      },
    };
  }, [attemptChange, load, say, checkPurchases, readPurchases, gather]);

  return {
    status,
    error,
    retry: () => setAttempt((n) => n + 1),
    wishlist,
    entries,
    /** The group of each game that is in one. */
    folders,
    places,
    branches,
    /** How many games of the wishlist lie in no group. */
    onWishlist,
    /** Games gathered before anything is decided. They are out of sight in the lists but keep their group and their intention. */
    collection,
    held,
    loading: status === "ready" && !settled,
    expected,
    tagNames,
    groups,
    dynamicGroups,
    dynamicGames,
    labels,
    purchases,
    canSeeLibrary: me.canSeeLibrary,
    visit,
    refreshHours,
    purchaseWait,
    /** When the wishlist was last read, in Unix seconds. */
    readAt: Math.max(readAt, checkedOnce),
    friends,
    received,
    sent,
    areas,
    /** The games of each area, with what each one waits for. */
    placed,
    /** Questions between friends whether they would get a game too. */
    asks,
    load,
    importing,
    country: me.country,
    money,
    actions,
  };
}

const unixNow = () => Math.floor(Date.now() / 1000);

const inOrder = <T extends { id: string }>(list: T[], ids: string[]) => [...list].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

export type Library = ReturnType<typeof useLibrary>;

export function moneyFormatter(games: Iterable<Game>): (amount: number) => string {
  let sample = "$0.00";
  for (const game of games) {
    if (game.price) {
      sample = game.price.text;
      break;
    }
  }
  return (amount) => formatLike(sample, amount);
}
