import { Link } from "@tanstack/react-router";
import { ExternalLink, Video } from "lucide-react";
import { primaryBtn } from "@/components/ui";
import { isInLms } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Opens the class on a page of the LMS, or the link of another app in a new tab. */
export function JoinLive({ id, platform, url, className }: { id: number; platform: string; url: string; className?: string }) {
  if (isInLms(platform)) {
    return (
      <Link to="/live/$id" params={{ id: String(id) }} className={cn(primaryBtn, "shrink-0", className)}>
        <Video className="size-4" /> Join
      </Link>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className={cn(primaryBtn, "shrink-0", className)}>
      Join <ExternalLink className="size-4" />
    </a>
  );
}
