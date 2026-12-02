import { withTorrentTimeout } from "@/services/torrents/http";
import { fetchEztvTorrents } from "@/services/torrents/providers/eztv";
import { fetchNyaaTorrents } from "@/services/torrents/providers/nyaa";
import { fetchTpbTorrents } from "@/services/torrents/providers/tpb";
import { fetchYtsTorrents } from "@/services/torrents/providers/yts";
import { structureTorrents } from "@/services/torrents/structure";
import type { Movie, MovieTorrent } from "@/types/movie";

const PROVIDER_TIMEOUT_MS = 5_000;
const EZTV_TIMEOUT_MS = 6_000;
const EMPTY: MovieTorrent[] = [];

export const isAnime = (movie: Movie): boolean =>
  movie.mediaType === "tv" &&
  (movie.language === "ja" ||
    movie.genres.some((genre) => genre.toLowerCase().includes("anime")));

const dedupeTorrents = (torrents: MovieTorrent[]): MovieTorrent[] => {
  const byHash = new Map<string, MovieTorrent>();
  for (const torrent of torrents) {
    if (!torrent.hash) continue;
    const existing = byHash.get(torrent.hash);
    if (!existing || torrent.seeds > existing.seeds) {
      byHash.set(torrent.hash, torrent);
    }
  }
  return [...byHash.values()].sort((a, b) => b.seeds - a.seeds);
};

// ── Dispatcher ───────────────────────────────────────────────
export const searchTorrents = async (movie: Movie): Promise<MovieTorrent[]> => {
  let torrents: MovieTorrent[];

  if (movie.mediaType === "movie") {
    const [yts, tpb] = await Promise.all([
      withTorrentTimeout(fetchYtsTorrents(movie), EMPTY, PROVIDER_TIMEOUT_MS),
      withTorrentTimeout(
        fetchTpbTorrents(movie, 200),
        EMPTY,
        PROVIDER_TIMEOUT_MS,
      ),
    ]);
    torrents = dedupeTorrents(yts.length > 0 ? yts : tpb);
  } else if (isAnime(movie)) {
    const [nyaa, tpb] = await Promise.all([
      withTorrentTimeout(fetchNyaaTorrents(movie), EMPTY, PROVIDER_TIMEOUT_MS),
      withTorrentTimeout(
        fetchTpbTorrents(movie, 214),
        EMPTY,
        PROVIDER_TIMEOUT_MS,
      ),
    ]);
    torrents = dedupeTorrents(nyaa.length > 0 ? nyaa : tpb);
  } else {
    // Per-season searches fill in seasons the broad query missed so every
    // season of a series is discoverable. Run every provider at the same time:
    // a hanging index must not discard the results another provider returned.
    const maxSeasons = movie.numberOfSeasons ?? 0;
    const seasonQueries = Array.from({ length: maxSeasons }, (_, i) =>
      withTorrentTimeout(
        fetchTpbTorrents(movie, 208, i + 1),
        EMPTY,
        PROVIDER_TIMEOUT_MS,
      ),
    );
    const [eztv, tpb, seasonResults] = await Promise.all([
      withTorrentTimeout(fetchEztvTorrents(movie), EMPTY, EZTV_TIMEOUT_MS),
      withTorrentTimeout(
        fetchTpbTorrents(movie, 208),
        EMPTY,
        PROVIDER_TIMEOUT_MS,
      ),
      Promise.all(seasonQueries),
    ]);
    torrents = dedupeTorrents([...eztv, ...tpb, ...seasonResults.flat()]);
  }

  return structureTorrents(torrents, movie);
};
