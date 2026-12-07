import { useEffect, useRef, type JSX } from "react";
import { useActiveMap } from "../../db/DataContext";
import type { MapInf } from "../../definitions/TerraLogger";
import { useMapScene } from "./MapSceneProvider";
import "./MapSceneHost.css";

export default function MapSceneHost(): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  const controller = useMapScene();
  const activeMap = useActiveMap<MapInf>();
  const mapId = activeMap?.mapId;
  const svg = activeMap?.SVG;
  const width = activeMap?.info.width;
  const height = activeMap?.info.height;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    controller.attach(host);
    return () => controller.detach();
  }, [controller]);

  useEffect(() => {
    if (!mapId || !svg || width === undefined || height === undefined) {
      controller.setMap(null);
      return;
    }
    controller.setMap({ id: mapId, svg, width, height });
  }, [controller, mapId, svg, width, height]);

  return <div ref={hostRef} className="MapSceneHost" aria-hidden="true" />;
}
