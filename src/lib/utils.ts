import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Merges Tailwind classes cleanly so later classes override earlier ones
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Extract video provider & safe embed URL (no share/related-video clutter)
export function parseVideoSource(rawUrl: string | null | undefined): {
  provider: "youtube" | "vimeo" | "drive" | "none";
  youtubeId: string | null;
  embedUrl: string | null;
} {
  if (!rawUrl) return { provider: "none", youtubeId: null, embedUrl: null };
  const url = rawUrl.trim();
  if (!url) return { provider: "none", youtubeId: null, embedUrl: null };

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0] || null;
      return id
        ? {
            provider: "youtube",
            youtubeId: id,
            embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1`,
          }
        : { provider: "none", youtubeId: null, embedUrl: null };
    }

    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = parsed.pathname.startsWith("/embed/")
        ? parsed.pathname.split("/embed/")[1]?.split("/")[0] || null
        : parsed.searchParams.get("v");
      return id
        ? {
            provider: "youtube",
            youtubeId: id,
            embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1`,
          }
        : { provider: "none", youtubeId: null, embedUrl: null };
    }

    if (host === "vimeo.com") {
      const id = parsed.pathname.split("/").filter(Boolean).pop() || null;
      return id
        ? { provider: "vimeo", youtubeId: null, embedUrl: `https://player.vimeo.com/video/${id}?dnt=1&title=0&byline=0&portrait=0` }
        : { provider: "none", youtubeId: null, embedUrl: null };
    }

    if (host === "player.vimeo.com") {
      return { provider: "vimeo", youtubeId: null, embedUrl: url };
    }

    if (host === "drive.google.com") {
      const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (match?.[1]) {
        return {
          provider: "drive",
          youtubeId: null,
          embedUrl: `https://drive.google.com/file/d/${match[1]}/preview`,
        };
      }
    }
  } catch {
    return { provider: "none", youtubeId: null, embedUrl: null };
  }

  return { provider: "none", youtubeId: null, embedUrl: null };
}

export function toVideoEmbedUrl(rawUrl: string | null | undefined): string | null {
  return parseVideoSource(rawUrl).embedUrl;
}

export function toNotesPreviewUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const url = rawUrl.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "drive.google.com") {
      const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      if (match?.[1]) return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
    return url;
  } catch {
    return null;
  }
}

export function formatDatePK(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTimePK(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatCurrencyPKR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `Rs. ${num.toLocaleString("en-PK")}`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "TC";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
