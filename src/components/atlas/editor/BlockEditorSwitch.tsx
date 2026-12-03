import {
  EraEventsBlockEditor,
  HistoricalEventBlockEditor,
  HistoricalEventHeaderBlockEditor,
  HistoricalEventParticipantsBlockEditor,
} from "./blockEditors/EraEventsBlockEditor";
import {
  DevelopmentalEraBlockEditor,
  EraChronologyBlockEditor,
} from "./blockEditors/EraChronologyBlockEditor";
import { GeographyBlockEditor } from "./blockEditors/GeographyBlockEditor";
import { EconomyBlockEditor } from "./blockEditors/EconomyBlockEditor";
import type {
  AtlasBlock,
  AtlasEditorContext,
} from "../../../definitions/Atlas";
import {
  ChipListBlockEditor,
  NPCGroupsBlockEditor,
} from "./blockEditors/ChipListBlockEditor";
import {
  NPCCurrentLocationBlockEditor,
  NPCHistoryBlockEditor,
} from "./blockEditors/NPCStructuredBlockEditors";
import { CountryCitiesMembershipEditor } from "./blockEditors/CountryCitiesMembershipEditor";
import { DescriptionBlockEditor } from "./blockEditors/DescriptionBlockEditor";
import { DetailsListBlockEditor } from "./blockEditors/DetailsListBlockEditor";
import { DiplomacyBlockEditor } from "./blockEditors/DiplomacyBlockEditor";
import { EntityBlockEditor } from "./blockEditors/EntityBlockEditor";
import { HeadingBlockEditor } from "./blockEditors/HeadingBlockEditor";
import { LinkButtonBlockEditor } from "./blockEditors/LinkButtonBlockEditor";
import { MembershipBlockEditor } from "./blockEditors/MembershipBlockEditor";
import { MilitaryBlockEditor } from "./blockEditors/MilitaryBlockEditor";
import { RichTextBlockEditor } from "./blockEditors/RichTextBlockEditor";
import { RelationshipListBlockEditor } from "./blockEditors/RelationshipListBlockEditor";
import { SplitListBlockEditor } from "./blockEditors/SplitListBlockEditor";

export function BlockEditorSwitch({
  block,
  context,
  onChange,
}: {
  block: AtlasBlock;
  context: AtlasEditorContext;
  onChange: (block: AtlasBlock) => void;
}) {
  if (block.type === "developmentalEraPlacements")
    return <DevelopmentalEraBlockEditor context={context} />;

  if (block.type === "eraTimeline")
    return <EraEventsBlockEditor context={context} />;

  if (block.type === "historicalEventChronology")
    return <HistoricalEventBlockEditor block={block} context={context} />;

  if (block.type === "historicalEventHeader")
    return <HistoricalEventHeaderBlockEditor context={context} />;

  if (block.type === "historicalEventReferences")
    return <HistoricalEventParticipantsBlockEditor context={context} />;

  if (block.type === "historicalEventSource") return null;

  if (block.type === "eraChronology")
    return <EraChronologyBlockEditor context={context} />;

  if (block.type === "geographySummary")
    return <GeographyBlockEditor context={context} />;

  if (block.type === "economySummary")
    return (
      <EconomyBlockEditor context={context} onTradeBlockChange={onChange} />
    );

  if (
    block.type === "relationship-list" ||
    block.editor.editorType === "relationship-list"
  ) {
    return <RelationshipListBlockEditor block={block} context={context} />;
  }

  if (context.sourceType === "npc" && block.type === "current-location") {
    return <NPCCurrentLocationBlockEditor context={context} />;
  }

  if (context.sourceType === "npc" && block.type === "history-timeline") {
    return <NPCHistoryBlockEditor block={block} context={context} />;
  }

  if (
    context.sourceType === "npc" &&
    block.type === "entityChipList" &&
    block.binding?.entityPath === "groups"
  ) {
    return <NPCGroupsBlockEditor context={context} />;
  }

  if (isCountryCitiesMembershipBlock(block, context)) {
    return <CountryCitiesMembershipEditor context={context} />;
  }

  if (isDescriptionBlock(block)) {
    return <DescriptionBlockEditor context={context} />;
  }

  if (isCountryDiplomacyBlock(block)) {
    return <DiplomacyBlockEditor context={context} />;
  }

  if (isCountryMilitaryBlock(block)) {
    return <MilitaryBlockEditor context={context} />;
  }

  if (block.type === "splitList" || block.editor.editorType === "splitList") {
    return (
      <SplitListBlockEditor
        block={block}
        context={context}
        onChange={onChange}
      />
    );
  }

  if (block.dataMode === "entity" || block.dataMode === "computed") {
    return <EntityBlockEditor block={block} context={context} />;
  }

  if (!block.editor.editable) {
    return <EntityBlockEditor block={block} context={context} />;
  }

  switch (block.editor.editorType ?? block.type) {
    case "richText":
      return <RichTextBlockEditor block={block} onChange={onChange} />;

    case "heading":
      return <HeadingBlockEditor block={block} onChange={onChange} />;

    case "detailsList":
      return (
        <DetailsListBlockEditor
          block={block}
          context={context}
          onChange={onChange}
        />
      );

    case "chipList":
      return <ChipListBlockEditor block={block} onChange={onChange} />;

    case "linkButton":
      return <LinkButtonBlockEditor block={block} onChange={onChange} />;

    case "membership":
      return <MembershipBlockEditor block={block} onChange={onChange} />;

    default:
      return <pre>{JSON.stringify(block.props, null, 2)}</pre>;
  }
}

function isCountryMilitaryBlock(block: AtlasBlock): boolean {
  return (
    block.type === "countryMilitary" ||
    block.binding?.resolver === "country.military" ||
    block.binding?.resolver === "country.political.military" ||
    block.binding?.entityPath === "political.military" ||
    block.binding?.entityPath === "country.political.military"
  );
}

function isCountryDiplomacyBlock(block: AtlasBlock): boolean {
  return (
    block.type === "countryDiplomacy" ||
    block.binding?.resolver === "country.political.diplomacy"
  );
}

function isDescriptionBlock(block: AtlasBlock): boolean {
  return (
    block.type === "description" ||
    block.editor.editorType === "description" ||
    block.binding?.resolver === "generic.description"
  );
}

function isCountryCitiesMembershipBlock(
  block: AtlasBlock,
  context: AtlasEditorContext,
): boolean {
  if (context.sourceType !== "country") return false;

  const label = String(
    block.label ?? block.props?.label ?? block.props?.title ?? "",
  ).toLowerCase();

  const entityPath = String(
    block.props?.entityPath ??
      (block.binding as { path?: string } | undefined)?.path ??
      "",
  );

  return (
    block.type === "countryCities" ||
    entityPath === "cities" ||
    label === "cities" ||
    label === "major cities"
  );
}
