import { getDefaultEraBlocks } from "./blocks/era";
import { getDevelopmentalEraBlocks, getHistoricalEventBlocks } from "../../builder/eraMarkdown";
import type {
  ExportSourceType,
  MarkdownBlock,
  MarkdownDocumentTemplate,
} from "../../builder/exportTypes";
import { getDefaultCultureBlocks } from "./blocks/culture";
import { getDefaultReligionBlocks } from "./blocks/religion";
import { defaultFrontmatterBlock } from "./blocks/universal/frontmatter";
import { createDefaultTitleBlock } from "./blocks/universal/title";
import { getDefaultNoteBlocks } from "./blocks/note";
import { getDefaultCityBlocks } from "./blocks/city";
import { getDefaultCountryBlocks } from "./blocks/country";
import { getDefaultMapBlocks } from "./blocks/map";
import { getDefaultNPCBlocks } from "./blocks/npc";

export const defaultTemplate: MarkdownDocumentTemplate = {
  id: "default",
  label: "Default",

  getBlocks(sourceType: ExportSourceType): MarkdownBlock[] {
    switch (sourceType) {
      case "poi":
      case "military":
        return [defaultFrontmatterBlock];
      case "city":
        return getDefaultCityBlocks();
      case "country":
        return getDefaultCountryBlocks();
      case "culture":
        return getDefaultCultureBlocks();
      case "note":
        return getDefaultNoteBlocks();
      case "religion":
        return getDefaultReligionBlocks();
      case "map":
        return getDefaultMapBlocks();
      case "developmentalEra":
        return getDevelopmentalEraBlocks();
      case "historicalEvent":
        return getHistoricalEventBlocks();
      case "era":
        return getDefaultEraBlocks();
      case "npc":
        return getDefaultNPCBlocks();


      default:
        return [
          defaultFrontmatterBlock,
          createDefaultTitleBlock("Title"),
        ];
    }
  },
};
