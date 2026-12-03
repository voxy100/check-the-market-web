import cfg from "./news-accounts.json";

export type NewsAccountConfig = { handle: string; enabled: boolean };
export const NEWS_WINDOW_HOURS: number = cfg.windowHours;
export const NEWS_PER_ACCOUNT: number = cfg.perAccount;
/** Accounts shown in the News feed. Edit news-accounts.json (same folder) to change them. */
export const NEWS_ACCOUNTS: NewsAccountConfig[] = cfg.accounts;
