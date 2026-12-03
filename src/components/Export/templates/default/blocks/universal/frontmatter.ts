import type { MarkdownBlock } from "../../../../builder/exportTypes";
import { readString } from "../../../../builder/markdownUtils";
import { getNoteCategory } from "../../../../../atlas/adapters/noteAdapter";
import type { TLNote } from "../../../../../../definitions/TerraLogger";

export const defaultFrontmatterBlock: MarkdownBlock = {
  id: "default.frontmatter",

  render({ entity, sourceType, templateId, data }) {
    if (
      templateId === "boti" &&
      (sourceType === "poi" || sourceType === "military")
    ) {
      const country = data.Countries.find(
        (entry) => entry._id === entity.countryId,
      );
      const marker = entity.marker as { type?: string } | undefined;
      return [
        "---",
        `BANNER: ${quoteYamlString(sourceType === "military" ? "[[Military-Banner.jpg]]" : "[[POI-Banner.jpg]]")}`,
        `Type: ${quoteYamlString(sourceType === "military" ? "Military" : "Point of Interest")}`,
        `Name: ${quoteYamlString(readString(entity, "name"))}`,
        `aliases: ${JSON.stringify(entity.aliases ?? [])}`,
        country ? `Allegiance: ${quoteYamlString(country.name)}` : "",
        marker?.type ? `Category: ${quoteYamlString(marker.type)}` : "",
        entity.kind ? `Kind: ${quoteYamlString(String(entity.kind))}` : "",
        "---",
      ]
        .filter(Boolean)
        .join("\n");
    }
    const name =
      readString(entity, "name") ||
      readString(entity, "nameFull") ||
      readString(entity, "title");

    const category =
      sourceType === "note" ? getNoteCategory(entity as TLNote) : undefined;
    const isTravelNote =
      category?.id === "journey" ||
      category?.id === "route" ||
      category?.id.startsWith("route:");

    const lines = [
      "---",
      `type: ${sourceType}`,
      isTravelNote && category
        ? `note_type: ${quoteYamlString(category.label)}`
        : "",
      isTravelNote
        ? `source_note_id: ${quoteYamlString(readString(entity, "id"))}`
        : "",
      name ? `name: ${quoteYamlString(name)}` : "",
      "---",
    ].filter(Boolean);

    return lines.join("\n");
  },
};

function quoteYamlString(value: string): string {
  return JSON.stringify(value);
}
