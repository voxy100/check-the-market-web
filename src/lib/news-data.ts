import "server-only";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { EMPTY_FEED, parseFeed, type NewsFeed } from "./news";

/** Reads data/news-feed.json (committed snapshot). A missing or broken file gives an empty feed, never an error. */
export function loadNewsFeed(): NewsFeed {
  try {
    const f = path.join(process.cwd(), "data/news-feed.json");
    if (!existsSync(f)) return EMPTY_FEED;
    return parseFeed(JSON.parse(readFileSync(f, "utf8")));
  } catch {
    return EMPTY_FEED;
  }
}
