import type {
  AtlasEditorContext,
  AtlasSourceType,
} from "../../../../definitions/Atlas";
import type { TLNote } from "../../../../definitions/TerraLogger";
import {
  createRichTextJson,
  htmlToRichTextJson,
  readPlainTextFromRichTextValue,
  richTextJsonToHtml,
} from "../../core/richText";
import { RichTextEditor } from "../../rte/RichTextEditor";

type DescriptionSource = {
  key: string;
  json: string;
  format?: "html";
  entityPath: "description" | "legend";
};

export function DescriptionBlockEditor({
  context,
}: {
  context: AtlasEditorContext;
}) {
  const source = resolveDescriptionEditorSource(context);

  return (
    <DescriptionEditor key={source.key} context={context} source={source} />
  );
}

function DescriptionEditor({
  context,
  source,
}: {
  context: AtlasEditorContext;
  source: DescriptionSource;
}) {
  function handleChange(json: string) {
    const plainText = readPlainTextFromRichTextValue(json).trim();

    const html =
      source.format === "html"
        ? json.trim()
        : plainText
          ? richTextJsonToHtml(json).trim()
          : "";

    context.onEntityFieldChange({
      path: source.entityPath,
      value: html,
    });
  }

  return (
    <div className="atlas-description-editor">
      <RichTextEditor
        value={source.json}
        format={source.format}
        onChange={handleChange}
      />
    </div>
  );
}

function resolveDescriptionEditorSource(
  context: AtlasEditorContext,
): DescriptionSource {
  const entityPath = getDescriptionEntityPath(context.sourceType);
  const entityDescription = getEntityDescriptionValue(
    context.entity,
    entityPath,
  );
  const sourceKey = getDescriptionSourceKey(context);

  if (context.sourceType === "note") {
    const isTravelNote = /^(?:journey|route(?:Label)?)\d+$/i.test(
      (context.entity as TLNote).id,
    );
    const json = normalizeDescriptionToRichTextJson(entityDescription);
    return {
      key: sourceKey,
      json: isTravelNote
        ? looksLikeHtml(entityDescription)
          ? entityDescription
          : richTextJsonToHtml(json)
        : json,
      format: isTravelNote ? "html" : undefined,
      entityPath,
    };
  }

  return {
    key: sourceKey,
    json: normalizeDescriptionToRichTextJson(entityDescription),
    entityPath,
  };
}

function getDescriptionEntityPath(
  sourceType: AtlasSourceType,
): "description" | "legend" {
  return sourceType === "note" ? "legend" : "description";
}

function getEntityDescriptionValue(
  entity: unknown,
  path: "description" | "legend",
): string {
  if (!entity || typeof entity !== "object") return "";

  const record = entity as Record<string, unknown>;
  const value = record[path];

  return typeof value === "string" ? value : "";
}

function normalizeDescriptionToRichTextJson(value: string): string {
  const trimmed = value.trim();

  if (!trimmed) return createRichTextJson("");

  if (looksLikeRichTextJson(trimmed)) {
    return trimmed;
  }

  if (looksLikeHtml(trimmed)) {
    return htmlToRichTextJson(trimmed);
  }

  return createRichTextJson(trimmed);
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function looksLikeRichTextJson(value: string): boolean {
  return (
    value.startsWith("{") && value.includes('"type"') && value.includes('"doc"')
  );
}

function getDescriptionSourceKey(context: AtlasEditorContext): string {
  const entityId = getEntityId(context.entity);

  return `${context.sourceType}:${entityId}:entity`;
}

function getEntityId(entity: unknown): string {
  if (!entity || typeof entity !== "object") return "unknown";

  const record = entity as Record<string, unknown>;

  return String(record._id ?? record.id ?? record.name ?? "unknown");
}
