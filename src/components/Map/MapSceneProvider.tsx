import { createContext, useContext, useState, type JSX, type ReactNode } from "react";
import { MapSceneController } from "./MapSceneController";

const MapSceneContext = createContext<MapSceneController | null>(null);

export function MapSceneProvider({ children }: { children: ReactNode }): JSX.Element {
  const [controller] = useState(() => new MapSceneController());
  return <MapSceneContext.Provider value={controller}>{children}</MapSceneContext.Provider>;
}

export function useMapScene(): MapSceneController {
  const controller = useContext(MapSceneContext);
  if (!controller) throw new Error("MapSceneProvider is missing.");
  return controller;
}
