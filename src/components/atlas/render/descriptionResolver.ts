import type { AtlasRenderContext } from "../../../definitions/Atlas";
import { richTextJsonToHtml } from "../core/richText";

export type ResolvedDescription = {
  value: string;
  format: "text" | "html";
  source: "entity" | "fallback";
};

type DescribableEntity = {
  name?: string;
  nameFull?: string;
  description?: unknown;
  Description?: unknown;
  legend?: unknown;
  type?: string;
};

export function resolveGenericDescription(
  context: AtlasRenderContext,
): ResolvedDescription {
  const entity = context.entity as DescribableEntity;
  const sourceType = context.sourceType;

  // Source Notes transfer through the importer; retained conflicts cannot override entity text.
  const directDescription = getDirectEntityDescription(entity);

  if (directDescription.value) {
    return {
      ...directDescription,
      source: "entity",
    };
  }

  const entityName = entity.nameFull || entity.name || "This entry";

  return {
    value: `${entityName} is a ${
      sourceType === "developmentalEra"
        ? "Developmental Era"
        : sourceType === "poi"
          ? "Point of Interest"
          : sourceType === "military"
            ? "Military formation"
            : sourceType
    }.`,
    format: "text",
    source: "fallback",
  };
}

function getDirectEntityDescription(
  entity: DescribableEntity,
): Omit<ResolvedDescription, "source"> {
  const candidates = [entity.description, entity.Description, entity.legend];

  for (const candidate of candidates) {
    const description = normalizeDescriptionValue(candidate);

    if (description.value) return description;
  }

  return {
    value: "",
    format: "text",
  };
}

function normalizeDescriptionValue(
  value: unknown,
): Omit<ResolvedDescription, "source"> {
  if (value === undefined || value === null) {
    return {
      value: "",
      format: "text",
    };
  }

  if (typeof value !== "string") {
    return {
      value: String(value).trim(),
      format: "text",
    };
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return {
      value: "",
      format: "text",
    };
  }

  if (looksLikeRichTextJson(trimmed)) {
    return {
      value: richTextJsonToHtml(trimmed),
      format: "html",
    };
  }

  if (looksLikeHtml(trimmed)) {
    return {
      value: trimmed,
      format: "html",
    };
  }

  return {
    value: trimmed,
    format: "text",
  };
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function looksLikeRichTextJson(value: string): boolean {
  return (
    value.startsWith("{") && value.includes('"type"') && value.includes('"doc"')
  );
}
