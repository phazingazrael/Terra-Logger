type Point = { x: number; y: number };
type Size = { width: number; height: number };

export type MapTransform = {
  scale: number;
  x: number;
  y: number;
};

export function defaultMapTransform(map: Size, viewport: Size): MapTransform | null {
  const dimensions = [map.width, map.height, viewport.width, viewport.height];
  if (dimensions.some((value) => !Number.isFinite(value) || value <= 0)) {
    return null;
  }

  const scale = Math.min(viewport.width / map.width, viewport.height / map.height);
  return {
    scale,
    x: (viewport.width - map.width * scale) / 2,
    y: (viewport.height - map.height * scale) / 2,
  };
}

export function mapToViewport(point: Point, transform: MapTransform): Point {
  return { x: point.x * transform.scale + transform.x, y: point.y * transform.scale + transform.y };
}

export function viewportToMap(point: Point, transform: MapTransform): Point {
  return { x: (point.x - transform.x) / transform.scale, y: (point.y - transform.y) / transform.scale };
}
