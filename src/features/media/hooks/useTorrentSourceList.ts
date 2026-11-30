import { useEffect, useMemo, useState } from "react";
import {
  buildTorrentGroups,
  type TorrentFilter,
  torrentMatchesEpisode,
  torrentSearchText,
} from "@/features/media/utils/torrentGroups";
import type { Movie, MovieTorrent } from "@/types/movie";

export interface TorrentListTarget {
  season?: number;
  episode?: number;
}

export const useTorrentSourceList = (
  movie: Movie | null,
  target: TorrentListTarget,
) => {
  const [query, setQuery] = useState("");
  const hasSeasonTarget = target.season != null;
  const [filter, setFilter] = useState<TorrentFilter>(
    hasSeasonTarget ? "episodes" : "all",
  );
  const [showAllTorrents, setShowAllTorrents] = useState(false);

  // Clearing a season/episode target (e.g. "Show all sources") must also reset
  // the filter, otherwise the list stays stuck on exact episodes.
  useEffect(() => {
    setFilter(hasSeasonTarget ? "episodes" : "all");
  }, [hasSeasonTarget]);

  const groups = useMemo(() => buildTorrentGroups(movie), [movie]);
  const hasTorrents = useMemo(
    () => (movie?.torrents?.length ?? 0) > 0,
    [movie],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const season = target.season;
    const base = (movie?.torrents ?? []).filter((torrent) => {
      if (season == null) return true;
      // A targeted search should still surface season/series packs, since
      // those are usually the only way to play a specific episode.
      if (torrent.kind === "season" && torrent.season === season) return true;
      if (torrent.kind === "series") return true;
      return (
        target.episode != null &&
        torrentMatchesEpisode(torrent, season, target.episode)
      );
    });
    const matches = base
      .filter((torrent) => torrentSearchText(torrent).includes(q))
      .sort((a, b) => b.seeds - a.seeds);
    if (hasSeasonTarget) return matches;
    if (filter === "seasons")
      return matches.filter((t) => t.kind === "season" || t.kind === "series");
    if (filter === "episodes")
      return matches.filter((t) => t.kind === "episode");
    return matches;
  }, [query, movie, filter, hasSeasonTarget, target.season, target.episode]);

  const filteredGroups = useMemo(() => {
    if (!movie) return [];
    let result = (() => {
      // With a season target the filter is hidden, so keep packs in play.
      if (hasSeasonTarget) {
        return groups.filter(
          (group) => group.seasonPacks.length > 0 || group.episodes.length > 0,
        );
      }
      if (filter === "seasons") {
        return groups
          .map((group) => ({ ...group, episodes: [] }))
          .filter((group) => group.seasonPacks.length > 0);
      }
      if (filter === "episodes") {
        return groups
          .map((group) => ({ ...group, seasonPacks: [] }))
          .filter((group) => group.episodes.length > 0);
      }
      return groups.filter(
        (group) => group.seasonPacks.length > 0 || group.episodes.length > 0,
      );
    })();

    const season = target.season;
    if (season != null) {
      // Keep this season's packs and series packs alongside exact episode
      // releases. A pack can be opened to pick any episode in the season.
      result = result
        .map((group) => {
          if (group.season === season) {
            return {
              ...group,
              episodes: group.episodes.filter((torrent) =>
                target.episode == null
                  ? true
                  : torrentMatchesEpisode(torrent, season, target.episode),
              ),
            };
          }
          if (group.season == null) {
            return { ...group, episodes: [] };
          }
          return { ...group, seasonPacks: [], episodes: [] };
        })
        .filter(
          (group) => group.seasonPacks.length > 0 || group.episodes.length > 0,
        );
    }

    if (!showAllTorrents) {
      if (movie.mediaType === "tv") {
        // TV: keep only the best season pack per group.
        result = result.map((group) => {
          if (group.seasonPacks.length <= 1) return group;
          const best = group.seasonPacks.reduce((a, b) =>
            b.seeds > a.seeds ? b : a,
          );
          return { ...group, seasonPacks: [best] };
        });
      } else {
        // Movies / anime: keep only the best torrent per quality level.
        result = result.map((group) => {
          const byQuality = new Map<string, MovieTorrent>();
          for (const torrent of group.seasonPacks) {
            const existing = byQuality.get(torrent.quality);
            if (!existing || torrent.seeds > existing.seeds) {
              byQuality.set(torrent.quality, torrent);
            }
          }
          return { ...group, seasonPacks: [...byQuality.values()] };
        });
      }
    }

    return result;
  }, [
    groups,
    filter,
    hasSeasonTarget,
    movie,
    showAllTorrents,
    target.season,
    target.episode,
  ]);

  // True whenever duplicates exist for any media type - does NOT depend on
  // showAllTorrents so the toggle stays visible even after being switched on.
  const hasCollapsedTorrents = useMemo(() => {
    if (!movie) return false;
    if (movie.mediaType === "tv") {
      return groups.some((group) => group.seasonPacks.length > 1);
    }
    // Movies / anime: check whether any quality bucket has more than one torrent.
    const byQuality = new Map<string, number>();
    for (const torrent of movie.torrents ?? []) {
      byQuality.set(torrent.quality, (byQuality.get(torrent.quality) ?? 0) + 1);
    }
    return [...byQuality.values()].some((count) => count > 1);
  }, [movie, groups]);

  const visibleTorrents = useMemo(() => {
    if (query.trim()) return results;
    return filteredGroups.flatMap((group) => [
      ...group.seasonPacks,
      ...group.episodes,
    ]);
  }, [filteredGroups, results, query]);

  const showFilters =
    movie?.mediaType === "tv" && !query.trim() && target.season == null;

  return {
    query,
    setQuery,
    filter,
    setFilter,
    showAllTorrents,
    setShowAllTorrents,
    groups,
    hasTorrents,
    results,
    filteredGroups,
    hasCollapsedTorrents,
    visibleTorrents,
    showFilters,
  };
};
