import type { AtlasBlockPlugin } from "../../../../definitions/Atlas";
import { eraBlockPlugins } from "./eraBlocks";
import { cityBlockPlugins } from "./cityBlocks";
import { countryBlockPlugins } from "./countryBlocks";
import { cultureBlockPlugins } from "./cultureBlocks";
import { genericBlockPlugins } from "./genericBlocks";
import { poiBlockPlugins } from "./poiBlocks";
import { militaryBlockPlugins } from "./militaryBlocks";
import { noteBlockPlugins } from "./noteBlocks";
import { npcBlockPlugins } from "./npcBlocks";
import { religionBlockPlugins } from "./religionBlocks";
import { historicalEventBlockPlugins } from "./historicalEventBlocks";

export const atlasBlockPlugins: Record<string, AtlasBlockPlugin> = {
  ...genericBlockPlugins,
  ...eraBlockPlugins,
  ...cityBlockPlugins,
  ...countryBlockPlugins,
  ...cultureBlockPlugins,
  ...religionBlockPlugins,
  ...historicalEventBlockPlugins,
  ...noteBlockPlugins,
  ...poiBlockPlugins,
  ...militaryBlockPlugins,
  ...npcBlockPlugins,
};
