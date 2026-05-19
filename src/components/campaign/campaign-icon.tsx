import { useEffect, useRef, useState } from "react";
import { Globe2, Image as ImageIcon, Loader2, Upload, X } from "lucide-react";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { Input } from "../ui/input";
import {
  campaignIconDisplayUrl,
  fetchFaviconPngDataUrl,
  normalizeWebsiteUrl,
  readIconFileAsDataUrl,
} from "../../lib/campaignIcons";
import { cn } from "../../lib/utils";
import type { Campaign } from "../../types";

function iconErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function CampaignIconAvatar({
  campaign,
  className,
  size = "md",
}: {
  campaign: Pick<Campaign, "name" | "iconUrl" | "websiteUrl" | "allowedLinks">;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const imageUrl = campaignIconDisplayUrl(campaign);
  const [imageFailed, setImageFailed] = useState(false);
  const initial = campaign.name.trim().slice(0, 1).toUpperCase();
  const hasImage = Boolean(imageUrl && !imageFailed);

  useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md text-muted-foreground",
        !hasImage && "border bg-muted",
        size === "sm" && "h-7 w-7 text-xs",
        size === "md" && "h-8 w-8 text-sm",
        size === "lg" && "h-14 w-14 text-lg",
        className,
      )}
    >
      {hasImage ? (
        <img src={imageUrl} alt="" className="h-full w-full object-cover" onError={() => setImageFailed(true)} />
      ) : initial ? (
        <span className="font-semibold">{initial}</span>
      ) : (
        <ImageIcon className={cn(size === "lg" ? "h-5 w-5" : "h-4 w-4")} />
      )}
    </span>
  );
}

export function CampaignIconField({
  campaign,
  isAssistantRunning,
  onChange,
}: {
  campaign: Campaign;
  isAssistantRunning?: boolean;
  onChange: (changes: Partial<Campaign>) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [isFetching, setIsFetching] = useState(false);
  const normalizedWebsiteUrl = normalizeWebsiteUrl(campaign.websiteUrl || "");
  const sourceLabel =
    campaign.iconSource === "upload"
      ? "Uploaded icon"
      : campaign.iconSource === "favicon"
        ? "Website favicon"
        : normalizedWebsiteUrl
          ? "Website favicon preview"
          : "No icon selected";

  async function fetchFaviconForUrl(input = campaign.websiteUrl) {
    const websiteUrl = normalizeWebsiteUrl(input || "");
    if (!websiteUrl) {
      setStatus("Enter a valid website URL first.");
      return;
    }

    setIsFetching(true);
    setStatus("Fetching favicon...");
    try {
      const iconUrl = await fetchFaviconPngDataUrl(websiteUrl);
      onChange({ websiteUrl, iconUrl, iconSource: "favicon" });
      setStatus("Favicon preview loaded.");
    } catch (error) {
      setStatus(iconErrorMessage(error, "Could not fetch favicon"));
    } finally {
      setIsFetching(false);
    }
  }

  async function handleIconUpload(file?: File) {
    if (!file) return;
    try {
      const iconUrl = await readIconFileAsDataUrl(file);
      onChange({ iconUrl, iconSource: "upload" });
      setStatus(`${file.name} ready.`);
    } catch (error) {
      setStatus(iconErrorMessage(error, "Could not read icon"));
    }
  }

  function handleWebsiteBlur() {
    const websiteUrl = normalizeWebsiteUrl(campaign.websiteUrl || "");
    if (!websiteUrl) {
      if ((campaign.websiteUrl || "").trim()) setStatus("Enter a valid website URL.");
      return;
    }

    if (websiteUrl !== campaign.websiteUrl) {
      onChange({ websiteUrl });
    }
    if (!isAssistantRunning && campaign.iconSource !== "upload") {
      void fetchFaviconForUrl(websiteUrl);
    }
  }

  return (
    <div className="grid gap-3 rounded-md border bg-background p-3 md:grid-cols-[auto_minmax(0,1fr)]">
      <CampaignIconAvatar campaign={campaign} size="lg" />
      <div className="grid min-w-0 gap-3">
        <Field label="Website URL" hint="Used to pull a PNG favicon when no uploaded icon is set.">
          <Input
            value={campaign.websiteUrl || ""}
            onChange={(event) => {
              onChange({ websiteUrl: event.target.value });
              if (campaign.iconSource === "favicon") {
                onChange({ websiteUrl: event.target.value, iconUrl: undefined, iconSource: undefined });
              }
            }}
            onBlur={handleWebsiteBlur}
            placeholder="https://example.com"
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            Upload
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!normalizedWebsiteUrl || isFetching || isAssistantRunning}
            onClick={() => void fetchFaviconForUrl()}
          >
            {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe2 className="h-4 w-4" />}
            Favicon
          </Button>
          {campaign.iconUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange({ iconUrl: undefined, iconSource: undefined });
                setStatus("Icon cleared.");
              }}
            >
              <X className="h-4 w-4" />
              Clear
            </Button>
          ) : null}
          <span className="text-xs text-muted-foreground">{status || sourceLabel}</span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.ico"
          className="hidden"
          onChange={(event) => {
            void handleIconUpload(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </div>
    </div>
  );
}
