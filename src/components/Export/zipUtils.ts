import type { FileSpec, ZipEntry } from "../../definitions/Export";

export function normalizeZipPath(p: string) {
  return String(p || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
}

export function exportPathKey(path: string): string {
  return normalizeZipPath(path)
    .replace(/\/+/g, "/")
    .normalize("NFC")
    .toLowerCase();
}

export function assertUniqueExportPaths(
  entries: ReadonlyArray<Pick<FileSpec, "path">>,
): void {
  const paths = new Map<string, string>();
  for (const entry of entries) {
    const key = exportPathKey(entry.path);
    const previous = paths.get(key);
    if (previous !== undefined) {
      throw new Error(
        `Duplicate export paths: "${previous}" and "${entry.path}". Archive creation stopped to prevent overwriting data.`,
      );
    }
    paths.set(key, entry.path);
  }
}

export function withBase(pathLike: string) {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
  const rel = String(pathLike).replace(/^\/+/, "");

  return `${base}/${rel}`;
}

export async function createMergedZipBlob(
  publicZipRelPath: string,
  entries: ReadonlyArray<ZipEntry>,
  onProgress?: (percent: number, currentFile?: string) => void,
  onDetail?: (message: string) => void,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");

  assertUniqueExportPaths(entries);
  const url = withBase(publicZipRelPath);
  onDetail?.(`Fetching base vault ZIP: ${url}`);
  const res = await fetch(url, { cache: "no-cache" });

  if (!res.ok) {
    throw new Error(`Failed to fetch base vault zip: ${url} (${res.status})`);
  }

  const ab = await res.arrayBuffer();
  onDetail?.(`Reading base vault ZIP (${ab.byteLength} bytes)`);
  const baseZip = await JSZip.loadAsync(ab);
  onDetail?.(
    `Loaded ${Object.keys(baseZip.files).length} base ZIP entries, including directories`,
  );

  const protectedPrefixes = [".obsidian/"];

  for (const entry of entries) {
    const pathInZip = normalizeZipPath(entry.path);

    if (
      protectedPrefixes.some((prefix) =>
        pathInZip.toLowerCase().startsWith(prefix),
      )
    ) {
      onDetail?.(`WARNING: Protected vault path skipped: ${pathInZip}`);
      continue;
    }

    const opts =
      entry.zipOptions ??
      (entry.content instanceof Uint8Array ? { binary: true } : undefined);

    if (baseZip.file(pathInZip))
      onDetail?.(`Replacing base vault file: ${pathInZip}`);
    baseZip.file(pathInZip, entry.content, opts);
  }

  onDetail?.(
    `Compressing merged vault: ${Object.keys(baseZip.files).length} ZIP entries, including directories`,
  );
  return baseZip.generateAsync(
    {
      type: "blob",
      compression: "DEFLATE",
    },
    (meta) => onProgress?.(Math.round(meta.percent), meta.currentFile ?? ""),
  );
}

export async function createZipBlob(
  files: FileSpec[],
  onProgress?: (percent: number, currentFile?: string) => void,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  assertUniqueExportPaths(files);
  const zip = new JSZip();

  for (const file of files) {
    zip.file(
      file.path,
      file.content,
      file.content instanceof Uint8Array ? { binary: true } : undefined,
    );
  }

  return zip.generateAsync(
    {
      type: "blob",
      compression: "DEFLATE",
    },
    onProgress
      ? (meta) => onProgress(Math.round(meta.percent), meta.currentFile ?? "")
      : undefined,
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = href;
  a.download = filename.endsWith(".zip") ? filename : `${filename}.zip`;

  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(href);
}
