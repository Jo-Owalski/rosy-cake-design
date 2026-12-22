/** Social networks shown on the site (footer, mobile menu, link-in-bio page) and in JSON-LD sameAs. */
export const SOCIAL_NETWORKS = ["instagram", "tiktok", "facebook", "youtube"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export type SocialLinks = Partial<Record<SocialNetwork, string>>;

const HOSTS: Record<SocialNetwork, string[]> = {
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  facebook: ["facebook.com", "fb.com", "fb.me"],
  youtube: ["youtube.com", "youtu.be"],
};
export const SOCIAL_LABELS: Record<SocialNetwork, string> = { instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", youtube: "YouTube" };

/** A profile link is https and on the network's own domain (no lookalikes, no other schemes). */
export function isSocialUrl(network: SocialNetwork, raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return HOSTS[network].some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Filled, valid links in display order. */
export function socialLinkList(links: SocialLinks | undefined | null): { network: SocialNetwork; label: string; url: string }[] {
  return SOCIAL_NETWORKS.flatMap((network) => {
    const url = links?.[network]?.trim();
    return url && isSocialUrl(network, url) ? [{ network, label: SOCIAL_LABELS[network], url }] : [];
  });
}
