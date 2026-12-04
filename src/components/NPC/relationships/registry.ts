import type { NPCEntityType } from "../../../definitions/TerraLogger";

export type NPCRelationshipDefinition = {
  id: string;
  label: string;
  inverseId: string;
  inverseLabel: string;
  allowedEntityTypes: readonly NPCEntityType[];
  createsInverseForNPC?: boolean;
};

const ALL_ENTITY_TYPES: readonly NPCEntityType[] = [
  "country",
  "city",
  "culture",
  "religion",
  "military",
  "poi",
  "npc",
];
const NPC_ONLY: readonly NPCEntityType[] = ["npc"];

export function toFormalCase(value: string): string {
  return value
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export const NPC_RELATIONSHIP_DEFINITIONS: readonly NPCRelationshipDefinition[] =
  [
    {
      id: "associated-with",
      label: "Associated With",
      inverseId: "associated-with",
      inverseLabel: "Associated With",
      allowedEntityTypes: ALL_ENTITY_TYPES,
    },
    {
      id: "commands",
      label: "Commands",
      inverseId: "commanded-by",
      inverseLabel: "Commanded By",
      allowedEntityTypes: ["military", "npc"],
      createsInverseForNPC: true,
    },
    {
      id: "commanded-by",
      label: "Commanded By",
      inverseId: "commands",
      inverseLabel: "Commands",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "reports-to",
      label: "Reports To",
      inverseId: "supervises",
      inverseLabel: "Supervises",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "supervises",
      label: "Supervises",
      inverseId: "reports-to",
      inverseLabel: "Reports To",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "parent",
      label: "Parent",
      inverseId: "child",
      inverseLabel: "Child",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "child",
      label: "Child",
      inverseId: "parent",
      inverseLabel: "Parent",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "grandparent",
      label: "Grandparent",
      inverseId: "grandchild",
      inverseLabel: "Grandchild",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "grandchild",
      label: "Grandchild",
      inverseId: "grandparent",
      inverseLabel: "Grandparent",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "guardian",
      label: "Guardian",
      inverseId: "ward",
      inverseLabel: "Ward",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "ward",
      label: "Ward",
      inverseId: "guardian",
      inverseLabel: "Guardian",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "spouse",
      label: "Spouse",
      inverseId: "spouse",
      inverseLabel: "Spouse",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "sibling",
      label: "Sibling",
      inverseId: "sibling",
      inverseLabel: "Sibling",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "mentor",
      label: "Mentor",
      inverseId: "student",
      inverseLabel: "Student",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "student",
      label: "Student",
      inverseId: "mentor",
      inverseLabel: "Mentor",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "employer",
      label: "Employer",
      inverseId: "employee",
      inverseLabel: "Employee",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "employee",
      label: "Employee",
      inverseId: "employer",
      inverseLabel: "Employer",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "friend",
      label: "Friend",
      inverseId: "friend",
      inverseLabel: "Friend",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "colleague",
      label: "Colleague",
      inverseId: "colleague",
      inverseLabel: "Colleague",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "ally",
      label: "Ally",
      inverseId: "ally",
      inverseLabel: "Ally",
      allowedEntityTypes: ALL_ENTITY_TYPES,
      createsInverseForNPC: true,
    },
    {
      id: "rival",
      label: "Rival",
      inverseId: "rival",
      inverseLabel: "Rival",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "enemy",
      label: "Enemy",
      inverseId: "enemy",
      inverseLabel: "Enemy",
      allowedEntityTypes: ALL_ENTITY_TYPES,
      createsInverseForNPC: true,
    },
    {
      id: "advisor",
      label: "Advisor",
      inverseId: "advised-by",
      inverseLabel: "Advised By",
      allowedEntityTypes: ALL_ENTITY_TYPES,
      createsInverseForNPC: true,
    },
    {
      id: "advises",
      label: "Advises",
      inverseId: "advised-by",
      inverseLabel: "Advised By",
      allowedEntityTypes: ALL_ENTITY_TYPES,
      createsInverseForNPC: true,
    },
    {
      id: "advised-by",
      label: "Advised By",
      inverseId: "advisor",
      inverseLabel: "Advisor",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "member",
      label: "Member",
      inverseId: "member",
      inverseLabel: "Member",
      allowedEntityTypes: ["culture", "religion", "military"],
    },
    {
      id: "leader",
      label: "Leader",
      inverseId: "led-by",
      inverseLabel: "Led By",
      allowedEntityTypes: [
        "country",
        "city",
        "culture",
        "religion",
        "military",
      ],
    },
    {
      id: "led-by",
      label: "Led By",
      inverseId: "leader",
      inverseLabel: "Leader",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "ruler",
      label: "Ruler",
      inverseId: "subject",
      inverseLabel: "Subject",
      allowedEntityTypes: ["country", "city"],
    },
    {
      id: "rules",
      label: "Rules",
      inverseId: "subject",
      inverseLabel: "Subject",
      allowedEntityTypes: ["country", "city"],
    },
    {
      id: "subject",
      label: "Subject",
      inverseId: "ruler",
      inverseLabel: "Ruler",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "leads",
      label: "Leads",
      inverseId: "led-by",
      inverseLabel: "Led By",
      allowedEntityTypes: [
        "country",
        "city",
        "culture",
        "religion",
        "military",
      ],
    },
    {
      id: "serves",
      label: "Serves",
      inverseId: "served-by",
      inverseLabel: "Served By",
      allowedEntityTypes: ALL_ENTITY_TYPES,
    },
    {
      id: "served-by",
      label: "Served By",
      inverseId: "serves",
      inverseLabel: "Serves",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "resident",
      label: "Resident",
      inverseId: "resident",
      inverseLabel: "Resident",
      allowedEntityTypes: ["country", "city"],
    },
    {
      id: "resides-in",
      label: "Resides In",
      inverseId: "resident",
      inverseLabel: "Resident",
      allowedEntityTypes: ["country", "city"],
    },
    {
      id: "works-in",
      label: "Works In",
      inverseId: "worker",
      inverseLabel: "Worker",
      allowedEntityTypes: ["country", "city", "military", "poi"],
    },
    {
      id: "worker",
      label: "Worker",
      inverseId: "works-in",
      inverseLabel: "Works In",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "represents",
      label: "Represents",
      inverseId: "represented-by",
      inverseLabel: "Represented By",
      allowedEntityTypes: ALL_ENTITY_TYPES,
      createsInverseForNPC: true,
    },
    {
      id: "represented-by",
      label: "Represented By",
      inverseId: "represents",
      inverseLabel: "Represents",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "protects",
      label: "Protects",
      inverseId: "protected-by",
      inverseLabel: "Protected By",
      allowedEntityTypes: ALL_ENTITY_TYPES,
    },
    {
      id: "protected-by",
      label: "Protected By",
      inverseId: "protects",
      inverseLabel: "Protects",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "stationed-in",
      label: "Stationed In",
      inverseId: "station",
      inverseLabel: "Station",
      allowedEntityTypes: ["country", "city", "military"],
    },
    {
      id: "station",
      label: "Station",
      inverseId: "stationed-in",
      inverseLabel: "Stationed In",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "headquartered-in",
      label: "Headquartered In",
      inverseId: "headquarters-of",
      inverseLabel: "Headquarters Of",
      allowedEntityTypes: ["city"],
    },
    {
      id: "headquarters-of",
      label: "Headquarters Of",
      inverseId: "headquartered-in",
      inverseLabel: "Headquartered In",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "supplies",
      label: "Supplies",
      inverseId: "supplied-by",
      inverseLabel: "Supplied By",
      allowedEntityTypes: ALL_ENTITY_TYPES,
    },
    {
      id: "supplied-by",
      label: "Supplied By",
      inverseId: "supplies",
      inverseLabel: "Supplies",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
    {
      id: "owner",
      label: "Owner",
      inverseId: "owned-by",
      inverseLabel: "Owned By",
      allowedEntityTypes: ["city"],
    },
    {
      id: "owned-by",
      label: "Owned By",
      inverseId: "owner",
      inverseLabel: "Owner",
      allowedEntityTypes: NPC_ONLY,
      createsInverseForNPC: true,
    },
  ] as const;

const byId = new Map(
  NPC_RELATIONSHIP_DEFINITIONS.map((definition) => [definition.id, definition]),
);

export function getNPCRelationshipDefinition(
  id: string,
): NPCRelationshipDefinition | undefined {
  return byId.get(id.trim().toLowerCase());
}

export function getNPCRelationshipLabel(id: string): string {
  return getNPCRelationshipDefinition(id)?.label ?? toFormalCase(id);
}

export function listNPCRelationshipDefinitions(
  entityType: NPCEntityType,
): readonly NPCRelationshipDefinition[] {
  return NPC_RELATIONSHIP_DEFINITIONS.filter((definition) =>
    definition.allowedEntityTypes.includes(entityType),
  );
}

export function getInverseNPCRelationshipType(id: string): string {
  return getNPCRelationshipDefinition(id)?.inverseId ?? id;
}
