import type { ReactNode } from "react";
import type {
  TLChronicleEdit,
  TLChronicleEvent,
  TLDevelopmentalEra,
  TLMapEra,
} from "./History";
import type {
  TLMapEconomy,
  MapInf,
  TLCity,
  TLCountry,
  TLCulture,
  TLNote,
  TLReligion,
  TLNPC,
  TLPointOfInterest,
  TLMilitaryEntity,
} from "./TerraLogger";

import type { Tag } from "./Common";

export const ATLAS_CONTENT_SCHEMA = "atlas/content/v1" as const;
export const ATLAS_CONTENT_VERSION = 1 as const;

export type AtlasSourceType =
  | "city"
  | "country"
  | "culture"
  | "religion"
  | "note"
  | "npc"
  | "era"
  | "developmentalEra"
  | "poi"
  | "military"
  | "historicalEvent";

export type AtlasEntity =
  | TLCity
  | TLCountry
  | TLCulture
  | TLReligion
  | TLNote
  | TLNPC
  | TLMapEra
  | TLDevelopmentalEra
  | TLPointOfInterest
  | TLMilitaryEntity
  | TLChronicleEvent;

export type AtlasEntityBySource = {
  city: TLCity;
  country: TLCountry;
  culture: TLCulture;
  religion: TLReligion;
  note: TLNote;
  npc: TLNPC;
  era: TLMapEra;
  developmentalEra: TLDevelopmentalEra;
  poi: TLPointOfInterest;
  military: TLMilitaryEntity;
  historicalEvent: TLChronicleEvent;
};

export type AtlasRelatedEntities = Partial<{
  cities: TLCity[];
  countries: TLCountry[];
  cultures: TLCulture[];
  religions: TLReligion[];
  notes: TLNote[];
  npcs: TLNPC[];
  eras: TLMapEra[];
  developmentalEras: TLDevelopmentalEra[];
  chronicleEvents: TLChronicleEvent[];
  pointsOfInterest: TLPointOfInterest[];
  military: TLMilitaryEntity[];
  tags: Tag[];
}>;

export type AtlasLayoutPreset = "content-grid" | "stack" | "sidebar";
export type AtlasDensity = "comfortable" | "compact";
export type AtlasGridSpan = "auto" | "single" | "wide" | "full";

export type AtlasContent = {
  schema: typeof ATLAS_CONTENT_SCHEMA;
  kind: "AtlasContent";
  version: typeof ATLAS_CONTENT_VERSION;
  id: string;
  source: {
    type: AtlasSourceType;
    entityId: string;
    mapId?: string;
  };
  meta: {
    title: string;
    summary?: string;
    createdAt?: string;
    updatedAt?: string;
    createdBy?: "map-loader" | "user" | "migration";
  };
  layout: {
    preset: AtlasLayoutPreset;
    className?: string;
    density?: AtlasDensity;
  };
  sections: AtlasSection[];
};

export type AtlasSectionVariant = "default" | "clear";

export type AtlasSectionWrapper = {
  className?: string;
  variant?: AtlasSectionVariant;
  layout?: AtlasLayoutPreset;
  gridSpan?: AtlasGridSpan;
};

export type AtlasSection = {
  id: string;
  kind: "section";
  presetId?: string;
  title: string;
  wrapper: AtlasSectionWrapper;
  editor: Partial<{
    editable: boolean;
    removable: boolean;
    reorderable: boolean;
    collapsed?: boolean;
    lockedReason?: string;
  }>;
  blocks: AtlasBlock[];
};

export type AtlasBlockDataMode = "static" | "entity" | "computed";

export type AtlasBlock = {
  id: string;
  kind: "block";
  type: string;
  presetId?: string;
  label?: string;
  dataMode: AtlasBlockDataMode;
  binding?: {
    entityPath?: string;
    relatedCollection?: keyof AtlasRelatedEntities;
    resolver?: string;
  };
  editor: {
    editable: boolean;
    removable: boolean;
    reorderable: boolean;
    editorType?: string;
  };
  props: Record<string, unknown>;
};

export type AtlasRelatedLookups = {
  citiesByCountryId?: Map<string, TLCity[]>;
  countriesByEntityId?: Map<string, TLCountry>;
  countriesByNumericId?: Map<number, TLCountry>;
  notesByNameAndType?: Map<string, TLNote>;
  tagsById?: Map<string, Tag>;
};

export type AtlasRenderContext<
  TSource extends AtlasSourceType = AtlasSourceType,
> = {
  economy?: TLMapEconomy;
  mapGeography?: AtlasGeographyData;
  section?: AtlasSection;
  sourceType: TSource;
  entity: AtlasEntityBySource[TSource];
  related?: AtlasRelatedEntities;
  relatedLookups?: AtlasRelatedLookups;
};

export type AtlasEntityFieldChange = {
  path: string;
  value: unknown;
};

export type AtlasGeographyData = Pick<MapInf, "biomes" | "geography">;

export type AtlasGeographySave = {
  mapId: string;
  before: AtlasGeographyData;
  after: AtlasGeographyData;
};

export type AtlasMapSave = {
  shared?: TLMapEconomy;
  geography?: AtlasGeographySave;
  cities?: TLCity[];
  chronicle?: TLChronicleEdit[];
};

export type AtlasRelatedUpdate =
  | { action: "create"; store: "chronicleEvents"; value: TLChronicleEvent }
  | {
      action: "update";
      store: "chronicleEvents";
      key: string;
      value: TLChronicleEdit;
    }
  | {
      action: "update";
      store: "maps";
      field?: "economy";
      key: string;
      value: TLMapEconomy;
    }
  | {
      action: "update";
      store: "maps";
      field: "geography";
      key: string;
      value: AtlasGeographySave;
    }
  | {
      action: "add";
      store: "tags";
      value: Tag & {
        mapId?: string;
      };
    }
  | {
      action: "update";
      store: "tags";
      key: string;
      value: Tag & {
        mapId?: string;
      };
    }
  | {
      action: "update";
      store: "notes";
      key: string;
      value: TLNote;
    }
  | {
      action: "update";
      store: "cities";
      key: string;
      value: TLCity;
    };

export type AtlasRelatedUpdateHandler = (update: AtlasRelatedUpdate) => void;

export type AtlasEditorContext<
  TSource extends AtlasSourceType = AtlasSourceType,
> = AtlasRenderContext<TSource> & {
  chronicleEdits?: readonly TLChronicleEdit[];
  onEntityFieldChange: (change: AtlasEntityFieldChange) => void;
  onRelatedUpdate: AtlasRelatedUpdateHandler;
};

export type AtlasPageEditorSavePayload<
  TSource extends AtlasSourceType = AtlasSourceType,
> = {
  content: AtlasContent;
  entity: AtlasEntityBySource[TSource];
  relatedUpdates?: AtlasRelatedUpdate[];
};

export type AtlasBlockPlugin = {
  type: string;
  label: string;
  shouldRender?: (props: {
    block: AtlasBlock;
    context: AtlasRenderContext;
  }) => boolean;
  Render: (props: {
    block: AtlasBlock;
    context: AtlasRenderContext;
  }) => ReactNode;
};

export type AtlasSectionPreset<
  TSource extends AtlasSourceType = AtlasSourceType,
> = {
  id: string;
  label: string;
  description: string;
  create: (entity: AtlasEntityBySource[TSource]) => AtlasSection;
};

export type AtlasBlockPreset<
  TSource extends AtlasSourceType = AtlasSourceType,
> = {
  id: string;
  label: string;
  description: string;
  create: (entity: AtlasEntityBySource[TSource]) => AtlasBlock;
};

export type AtlasAdapter<TSource extends AtlasSourceType = AtlasSourceType> = {
  sourceType: TSource;
  label: string;
  defaultLayout: AtlasLayoutPreset;
  resizableSectionClasses?: readonly string[];
  getEntityId: (entity: AtlasEntityBySource[TSource]) => string;
  getEntityTitle: (entity: AtlasEntityBySource[TSource]) => string;
  createDefaultContent: (entity: AtlasEntityBySource[TSource]) => AtlasContent;
  sectionPresets: AtlasSectionPreset<TSource>[];
  blockPresets: AtlasBlockPreset<TSource>[];
};

export type AtlasContentEntity<
  TSource extends AtlasSourceType = AtlasSourceType,
> = AtlasEntityBySource[TSource] & {
  content?: AtlasContent;
};
