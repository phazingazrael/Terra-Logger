import type {
  AtlasAdapter,
  AtlasEntityBySource,
  AtlasSourceType,
} from "../../../definitions/Atlas";
import { cityAdapter } from "./cityAdapter";
import { countryAdapter } from "./countryAdapter";
import { cultureAdapter } from "./cultureAdapter";
import { noteAdapter } from "./noteAdapter";
import { poiAdapter } from "./poiAdapter";
import { militaryAdapter } from "./militaryAdapter";
import { religionAdapter } from "./religionAdapter";
import { npcAdapter } from "./npcAdapter";
import { developmentalEraAdapter, eraAdapter } from "./eraAdapter";
import { historicalEventAdapter } from "./historicalEventAdapter";

export const atlasAdapters = {
  city: cityAdapter,
  country: countryAdapter,
  culture: cultureAdapter,
  religion: religionAdapter,
  note: noteAdapter,
  poi: poiAdapter,
  military: militaryAdapter,
  npc: npcAdapter,
  era: eraAdapter,
  developmentalEra: developmentalEraAdapter,
  historicalEvent: historicalEventAdapter,
} satisfies { [K in AtlasSourceType]: AtlasAdapter<K> };

export function getAtlasAdapter<TSource extends AtlasSourceType>(
  sourceType: TSource,
): AtlasAdapter<TSource> {
  return atlasAdapters[sourceType] as unknown as AtlasAdapter<TSource>;
}

export function createDefaultAtlasContent<TSource extends AtlasSourceType>(
  sourceType: TSource,
  entity: AtlasEntityBySource[TSource],
) {
  return getAtlasAdapter(sourceType).createDefaultContent(entity);
}
