import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AlertConditions, Friend, Game, Group, Labels, Me, PriceSince, Received, Reply, Sent, WishlistItem } from "../../shared/types";
import { api, explain } from "./api";
import { startOfDay } from "./dates";
import { byGame, toEntries } from "./games";
import { formatLike } from "../../shared/money";

type Status = "loading" | "ready" | "failed";

/** Loads everything the signed-in pages need and keeps it in step with the server. */
export function useLibrary(me: Me, sinceDate: string, say: (message: string) => void) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [games, setGames] = useState<Map<number, Game>>(new Map());
  const [expected, setExpected] = useState(0);
  const [settled, setSettled] = useState(false);
  const [tagNames, setTagNames] = useState<Record<number, string>>({});
  const [groups, setGroups] = useState<Group[]>([]);
  const [labels, setLabels] = useState<Labels>({});
  const [friends, setFriends] = useState<Friend[]>([]);
  const [received, setReceived] = useState<Received[]>([]);
  const [sent, setSent] = useState<Sent[]>([]);
  const requested = useRef(new Set<number>());
  const [since, setSince] = useState<Record<number, PriceSince>>({});
  const [importing, setImporting] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus("loading");
    setSettled(false);
    (async () => {
      const [items, groupList, labelMap, friendList, recommendations] = await Promise.all([
        api.wishlist(),
        api.groups(),
        api.labels(),
        api.friends(),
        api.recommendations(),
      ]);
      if (!current) return;
      setWishlist(items);
      setGroups(groupList);
      setLabels(labelMap);
      setFriends(friendList);
      setReceived(recommendations.received);
      setSent(recommendations.sent);
      const others = [...recommendations.received, ...recommendations.sent];
      const ids = [...new Set([...items.map((i) => i.appid), ...groupList.flatMap((g) => g.appids), ...others.map((r) => r.appid)])];
      requested.current = new Set(ids);
      setExpected(ids.length);
      setStatus("ready");
      // Tag names are a refinement. The list still works if they fail to load.
      api.tags().then((names) => current && setTagNames(names), () => {});
      await api.games(ids, (batch) => {
        if (current) setGames((map) => new Map([...map, ...batch.map((g) => [g.appid, g] as const)]));
      });
      if (current) setSettled(true);
    })().catch((e) => {
      if (!current) return;
      setError(explain(e));
      setStatus("failed");
    });
    return () => {
      current = false;
    };
  }, [attempt]);

  // Lowest prices are read once all games are in, because loading them also records today's prices.
  useEffect(() => {
    const from = startOfDay(sinceDate);
    if (from === null || !settled) {
      setSince({});
      return;
    }
    let current = true;
    const ids = [...games.values()].filter((g) => g.price).map((g) => g.appid);
    (async () => {
      const first = await api.pricesSince(ids, from);
      if (!current) return;
      setSince(first.prices);
      if (!me.canImportPrices || first.missing.length === 0) return;
      setImporting(true);
      await api.importPrices(first.missing);
      const second = await api.pricesSince(ids, from);
      if (current) setSince(second.prices);
    })()
      .catch((e) => current && say(`Past prices could not be loaded. ${explain(e)}`))
      .finally(() => current && setImporting(false));
    return () => {
      current = false;
    };
  }, [sinceDate, settled, games, me.canImportPrices, say]);

  const recs = useMemo(() => byGame(received, friends), [received, friends]);
  const entries = useMemo(() => toEntries(games, wishlist, labels, since, recs), [games, wishlist, labels, since, recs]);
  const grouped = useMemo(() => new Set(groups.flatMap((g) => g.appids)), [groups]);

  const money = useMemo(() => moneyFormatter(games.values()), [games]);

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

  const actions = useMemo(() => {
    const replace = (group: Group) => setGroups((list) => list.map((g) => (g.id === group.id ? group : g)));
    return {
      async createGroup(name: string, appids: number[]) {
        const group = await attemptChange(api.createGroup(name, appids));
        if (group) setGroups((list) => [...list, group]);
        return group;
      },
      async updateGroup(id: string, change: { name?: string; shared?: boolean }) {
        const group = await attemptChange(api.updateGroup(id, change));
        if (group) replace(group);
        return group;
      },
      async addToGroup(id: string, appids: number[]) {
        const group = await attemptChange(api.addToGroup(id, appids));
        if (group) replace(group);
        return group;
      },
      async removeFromGroup(id: string, appids: number[]) {
        const group = await attemptChange(api.removeFromGroup(id, appids));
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
        const done = await attemptChange(api.deleteGroup(id).then(() => true));
        if (done) setGroups((list) => list.filter((g) => g.id !== id));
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
  }, [attemptChange, load]);

  return {
    status,
    error,
    retry: () => setAttempt((n) => n + 1),
    wishlist,
    entries,
    grouped,
    loading: status === "ready" && !settled,
    expected,
    tagNames,
    groups,
    labels,
    friends,
    received,
    sent,
    load,
    importing,
    country: me.country,
    money,
    actions,
  };
}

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
