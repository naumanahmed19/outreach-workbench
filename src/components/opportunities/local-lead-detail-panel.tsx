import { ExternalLink, Globe, Mail, MapPin, Phone, Star } from "lucide-react";
import type { LocalLeadContact, LocalLeadProfile } from "../../types";
import { Badge } from "../ui/badge";

function contactIcon(kind: LocalLeadContact["kind"]) {
  if (kind === "phone") return Phone;
  if (kind === "email") return Mail;
  if (kind === "maps") return MapPin;
  return Globe;
}

function safeHref(contact: LocalLeadContact) {
  if (contact.kind === "phone") return `tel:${contact.value.replace(/\s+/g, "")}`;
  if (contact.kind === "email") return `mailto:${contact.value}`;
  return contact.value;
}

function metricValue(value: string | number | undefined) {
  if (value === undefined || value === "") return "None";
  return value;
}

export function LocalLeadDetailPanel({ profile }: { profile?: LocalLeadProfile }) {
  if (!profile) return null;

  return (
    <section className="mb-4 rounded-md border bg-card p-3 text-sm">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium">Local lead</div>
          <div className="mt-1 truncate text-xs text-muted-foreground">{profile.sourceQuery}</div>
        </div>
        <Badge tone={profile.enrichmentStatus === "website_enriched" ? "success" : "muted"}>
          {profile.enrichmentStatus.replace(/_/g, " ")}
        </Badge>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-sm bg-muted/35 px-2 py-2">
          <div className="text-[11px] font-medium uppercase tracking-normal text-muted-foreground">Category</div>
          <div className="mt-1 truncate font-medium">{metricValue(profile.category)}</div>
        </div>
        <div className="rounded-sm bg-muted/35 px-2 py-2">
          <div className="text-[11px] font-medium uppercase tracking-normal text-muted-foreground">Rating</div>
          <div className="mt-1 flex items-center gap-1.5 font-medium">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            <span>
              {typeof profile.rating === "number" ? profile.rating.toFixed(1) : "None"}
              {typeof profile.reviewCount === "number" ? ` · ${profile.reviewCount} reviews` : ""}
            </span>
          </div>
        </div>
        <div className="rounded-sm bg-muted/35 px-2 py-2 sm:col-span-2">
          <div className="text-[11px] font-medium uppercase tracking-normal text-muted-foreground">Address</div>
          <div className="mt-1 truncate font-medium">{metricValue(profile.address)}</div>
        </div>
      </div>

      {profile.contacts.length ? (
        <div className="mt-3 grid gap-1.5">
          {profile.contacts.map((contact) => {
            const Icon = contactIcon(contact.kind);
            return (
              <a
                key={contact.id}
                href={safeHref(contact)}
                target={contact.kind === "phone" || contact.kind === "email" ? undefined : "_blank"}
                rel="noreferrer"
                className="flex min-w-0 items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="shrink-0 font-medium">{contact.label}</span>
                <span className="min-w-0 truncate">{contact.value}</span>
                <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0" />
              </a>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
