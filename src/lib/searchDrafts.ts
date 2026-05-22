const newSearchRunPrefix = "__new_search__";

export function createNewSearchDraftId(campaignId: string) {
  return `${newSearchRunPrefix}_${campaignId}_${Date.now().toString(36)}`;
}

export function isNewSearchDraftId(value?: string) {
  return Boolean(value?.startsWith(newSearchRunPrefix));
}
