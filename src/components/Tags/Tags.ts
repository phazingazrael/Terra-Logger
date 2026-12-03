import defaultTags from "./tags.json";
import { v7 as uuidv7 } from "uuid";
import type { Tag } from "../../definitions/Common";

interface TagData {
  _id: string;
  Name: string;
  Tags: TagItem[];
  Type: string;
}

interface TagItem {
  _id: string;
  Default: boolean;
  Description: string;
  Name: string;
  Type: string;
}

const tagsData: TagData[] = defaultTags;

// Utility function to format tag names and types
const formatTagName = (tagName: string) => {
  if (typeof tagName !== "string") {
    // If tagName is not a string, return it as is
    return tagName;
  }
  // formatting logic here
  // replace camelCase with space-separated words
  return tagName.replace(/([a-z])([A-Z])/g, "$1 $2");
};

// Utility function to get all tags
export const getAllTags = () => {
  return tagsData.map((tag) => ({ ...tag, Name: formatTagName(tag.Name) }));
};

// Marker categories are free-form in AFMG; the authored catalog covers its pinned
// built-ins, while a map may supply additional categories without changing it.
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/story/markers-generator.ts
export function getAtlasEntityTags(
  type: "poi" | "military",
  subtype?: string,
  existing: readonly Tag[] = [],
  available: readonly Tag[] = [],
): Tag[] {
  const catalog = tagsData.flatMap((group) => group.Tags);
  const notesId = "0192be16-c07e-7801-9315-0ff0178d8eb0";
  const tags = existing.filter((tag) => tag._id !== notesId);
  const category =
    type === "military"
      ? subtype === "naval"
        ? "Fleet"
        : subtype === "land"
          ? "Regiment"
          : undefined
      : subtype === "party"
        ? "Adventuring Party"
        : subtype
            ?.trim()
            .split(/[-\s]+/)
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(" ");
  for (const name of [
    type === "poi" ? "Point of Interest" : "Military",
    category,
  ]) {
    if (!name || tags.some((tag) => tag.Name === name)) continue;
    const authored =
      catalog.find((tag) => tag.Name === name) ??
      available.find((tag) => tag.Name === name);
    tags.push(
      authored
        ? { ...authored }
        : {
            _id: uuidv7(),
            Name: name,
            Type: "Maps",
            Default: false,
            Description: `A map-defined Point of Interest category: ${subtype}.`,
          },
    );
  }
  return tags;
}
