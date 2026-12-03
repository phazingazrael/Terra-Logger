import type { AtlasEditorContext } from "../../../../definitions/Atlas";
import type { TLCountry } from "../../../../definitions/TerraLogger";
import { CountryMilitary } from "../../render/plugins/militaryBlocks";

export function MilitaryBlockEditor({
  context,
}: {
  context: AtlasEditorContext;
}) {
  if (context.sourceType !== "country") return null;
  return (
    <CountryMilitary
      country={context.entity as TLCountry}
      records={context.related?.military}
      editing
    />
  );
}
