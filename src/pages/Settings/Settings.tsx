import { Container } from "@mui/material";
import { type JSX, useEffect, useState } from "react";
import type { Context } from "../../definitions/Common";

import "./Settings.css";

import { useOutletContext } from "react-router-dom";
import MapManager from "../../components/MapManager/index";
import UploadMap from "../../components/UploadMap/UploadMap";

import { getAppSettings, setTheme } from "../../db/appSettings";
import type { AppInfo } from "../../definitions/AppInfo";
import GeneratorCatalogSettings from "./GeneratorCatalogSettings";

function Settings(): JSX.Element {
  const [app, setApp] = useState<AppInfo | null>(null);
  const { mapsList, setThemeName }: Context = useOutletContext();

  useEffect(() => {
    async function loadAppSettings(): Promise<void> {
      const appSettings = await getAppSettings();
      setApp(appSettings);
    }

    void loadAppSettings();
  }, []);

  const updateTheme = (newTheme: "light" | "dark") => {
    setApp((currentApp) => {
      if (!currentApp) return currentApp;
      const updatedApp = {
        ...currentApp,
        userSettings: { ...currentApp.userSettings, theme: newTheme },
      } as AppInfo;

      void setTheme(newTheme);
      setThemeName(newTheme);

      return updatedApp;
    });
  };

  return (
    <Container className="Settings">
      <div className="contentSubBody">
        <div className="section">
          {mapsList.length > 0 ? (
            <span id="MapsList">
              <MapManager />
            </span>
          ) : (
            <UploadMap />
          )}
        </div>

        <div className="section">
          <h4>General & Appearance Settings</h4>
          <div>
            <label htmlFor="themeSelect">Theme</label>
            <select
              id="themeSelect"
              className="select"
              value={app?.userSettings?.theme ?? "light"}
              onChange={(e) => updateTheme(e.target.value as "light" | "dark")}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>

        <div className="section">
          <h4>Display Settings</h4>
          <div className="sectionAlt">
            <label htmlFor="screenSize" style={{ marginRight: "10px" }}>
              Screen Size
            </label>
            <span id="screenSize">
              {app
                ? `${app.userSettings.screen.outerWidth} x ${app.userSettings.screen.outerHeight}`
                : "—"}
            </span>
          </div>
        </div>

        <div className="section">
          <GeneratorCatalogSettings />
        </div>
      </div>
    </Container>
  );
}

export default Settings;
