import type { AtlasContent } from "./Atlas";

export type TLEraEvent = {
  id: string;
  name: string;
  year: number;
  dateText?: string;
  description: string;
  npcHistory?: Array<{ npcId: string; entryId: string }>;
};

export type TLHistoryEra = {
  id: string;
  name: string;
  shortName: string;
  firstYear: number;
  finalYear: number;
  length: number;
  timelineStartYear: number;
  timelineEndYear: number;
  events?: TLEraEvent[];
  description?: string;
  content?: AtlasContent;
  createdAt: string;
  updatedAt?: string;
};

export type TLMapEra = Omit<TLHistoryEra, "createdAt"> & {
  _id: string;
  mapId: string;
  status: "current" | "previous";
  createdAt?: string;
};

export type TLCurrentHistoryEra = Pick<
  TLHistoryEra,
  "id" | "events" | "description" | "content" | "updatedAt"
> & { createdAt?: string };

export type TLHistoryEraReference = {
  id: string;
  name: string;
  shortName: string;
  year: number;
};

export type TLMapHistoryConfiguration = {
  currentEraMinimumYear: number;
  currentEra?: TLCurrentHistoryEra;
  previousEras: TLHistoryEra[];
};

export type TLDevelopmentalEraPlacement = {
  id: string;
  // Absolute chronology coordinates; resolve their historical-era/local-year labels on read.
  startYear: number;
  endYear: number;
  estimated: boolean;
  // Older placements remain explicitly unassigned.
  subject?: { type: "country" | "city"; entityId: string };
};

export type TLDevelopmentalEra = {
  id: string;
  _id: string;
  mapId: string;
  name: string;
  level: number;
  active: boolean;
  description: string;
  content?: AtlasContent;
  placements: TLDevelopmentalEraPlacement[];
  regionalEstimatesInitialized?: boolean;
  estimateBasis: { startYear: number; endYear: number };
  source?: { level: number; name: string; present: boolean };
  createdAt: string;
  updatedAt: string;
};

export type TLDevelopmentSummary = {
  level: number;
  eraId?: string;
  eraName?: string;
};

// Absolute chronology coordinates; omitted parts preserve the source date's precision.
export type TLChronicleDate = {
  year: number;
  month?: number;
  day?: number;
  hour?: number;
  minute?: number;
};

export type TLChronicleEntityReference = {
  basis?: "source" | "cell" | "replay";
  type:
    | "country"
    | "city"
    | "culture"
    | "religion"
    | "npc"
    | "military"
    | "poi"
    | "note";
  // Regiment identity is the pair (state, i), not i alone.
  target:
    | { entityId: string; source?: { id: number | string; state?: number } }
    | { entityId?: never; source: { id: number | string; state?: number } };
  role:
    | "attacker"
    | "defender"
    | "ally"
    | "suzerain"
    | "vassal"
    | "participant"
    | "location"
    | "context"
    | "commander"
    | "combatant"
    | "negotiator"
    | "witness"
    | "affected"
    | "orphaned"
    | "bereaved"
    | "traumatized"
    | "displaced";
};

export type TLChronicleEdit = {
  before: TLChronicleEvent;
  after: Pick<
    TLChronicleEvent,
    | "name"
    | "description"
    | "start"
    | "end"
    | "dateText"
    | "tags"
    | "order"
    | "npcHistory"
    | "content"
    | "parentId"
    | "references"
    | "type"
    | "location"
    | "act"
    | "origin"
  > & {
    battle?: Pick<NonNullable<TLChronicleEvent["battle"]>, "winner" | "status">;
  };
  removed: boolean;
};

export type TLChronicleEvent = {
  id: string;
  _id: string;
  mapId: string;
  deleted?: boolean;
  // AFMG's built-in event types are retained on import, while authored
  // Chronicle events may use a world-specific type such as succession.
  type: string;
  name: string;
  start: TLChronicleDate;
  end?: TLChronicleDate;
  dateText?: string;
  description: string;
  content?: AtlasContent;
  tags: string[];
  order: number;
  parentId?: string;
  references: TLChronicleEntityReference[];
  location?: { cell?: number; x?: number; y?: number };
  battle?: {
    winner: "attackers" | "defenders" | null;
    status: [string, string];
    replay?: Record<string, unknown>;
    fought?: Record<number, number>;
  };
  act?: string;
  npcHistory?: Array<{ npcId: string; entryId: string }>;
  // A promoted NPC-history entry remains locally owned. This is only the
  // reversible Chronicle projection that makes it visible world-wide.
  origin?: { kind: "npc-history"; npcId: string; entryId: string };
  legacy?: { eraId: string; eventId: string; order: number };
  // Full source baseline includes battle/replay fields and unresolved source references.
  source?: {
    eventId: number;
    present: boolean;
    deleted?: boolean;
    baseline: Record<string, unknown>;
    linkBaseline?: {
      parentId?: string;
      references: TLChronicleEntityReference[];
    };
    conflicts?: string[];
  };
  createdAt: string;
  updatedAt: string;
};
