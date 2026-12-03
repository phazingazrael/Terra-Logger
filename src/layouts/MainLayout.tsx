import {
  AppBar,
  Container,
  Grid,
  ThemeProvider,
  Toolbar,
  Typography,
} from "@mui/material";
import { createTheme } from "@mui/material/styles";
import { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { ProdAnalytics } from "../analytics";
import KaushanScript from "../assets/fonts/KaushanScript-Regular.ttf";
import Icon from "../assets/icon.png";
import MainNav from "../components/MainNav";
import { MapIconProvider } from "../components/icons/MapIcon";
import NavTrail from "../components/navTrail";
import { ContentMain } from "../components/Styled/contentMain";
import { getAppSettings } from "../db/appSettings";
import { useActiveMap, useDB } from "../db/DataContext";
import { getFullStore } from "../db/interactions";
import type { MapInf } from "../definitions/TerraLogger";

const light = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#8309ac",
    },
    secondary: {
      main: "#21d4e6",
    },
    background: {
      default: "#fff5da",
    },
  },
  components: {
    MuiAppBar: {
      styleOverrides: {
        colorSecondary: {
          color: "secondary",
        },
      },
    },
    MuiCssBaseline: {
      styleOverrides: `@font-face {
                        font-family: 'KaushanScript';
                        src: local('KaushanScript'), url(${KaushanScript}) format('truetype');
                    }`,
    },
  },
});

const dark = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: "#8309ac",
    },
    secondary: {
      main: "#21d4e6",
    },
    success: {
      main: "#0f0",
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: `@font-face {
                        font-family: 'KaushanScript';
                        src: local('KaushanScript'), url(${KaushanScript}) format('truetype');
                    }`,
    },
    MuiAppBar: {
      styleOverrides: {
        colorSecondary: {
          color: "secondary",
        },
      },
    },
    MuiStack: {
      styleOverrides: {
        root: {},
      },
    },
  },
});

function MainLayout() {
  const [mapsList, setMapsList] = useState<MapInf[]>([]);
  const { activeMapId } = useDB();
  const iconMap = useActiveMap<MapInf>();
  const [themeName, setThemeName] = useState<"light" | "dark">("light");
  const navigate = useNavigate();
  const location = useLocation();

  const selectedTheme = themeName === "light" ? light : dark;

  // Load theme from appSettings once on mount
  useEffect(() => {
    (async () => {
      const s = await getAppSettings();
      const appTheme = s?.userSettings?.theme;
      if (appTheme === "dark" || appTheme === "light") setThemeName(appTheme);
    })();
  }, []);

  // Centralized "reload maps list" helper, shared via Outlet context
  const reloadMapsList = useCallback(async () => {
    const mapsData = await getFullStore<MapInf>("maps");
    setMapsList(mapsData);
  }, []);

  // Load maps list once on mount
  useEffect(() => {
    void reloadMapsList();
  }, [reloadMapsList]);

  // Live-update theme when Settings broadcasts a change
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ theme: "light" | "dark" }>;
      if (ce.detail?.theme) setThemeName(ce.detail.theme);
    };
    window.addEventListener("theme-change", handler as EventListener);
    return () =>
      window.removeEventListener("theme-change", handler as EventListener);
  }, []);

  /**
   * Function to set the theme based on the user's preference.
   * If the user prefers a dark theme, the class "dark" is added to the root element.
   * If the user prefers a light theme, the class "dark" is removed from the root element.
   */
  useEffect(() => {
    const rootElement = document.getElementById("root");

    if (rootElement) {
      if (themeName === "dark") {
        // Add class "dark" to the root element
        rootElement.classList.add("dark");
      } else {
        // Remove class "dark" from the root element
        rootElement.classList.remove("dark");
      }
    }
    /**
     * The dependency array is set to [theme] so that the effect is re-run whenever the theme changes.
     * This ensures that the theme is updated correctly when the user changes their preference.
     */
  }, [themeName]);

  useEffect(() => {
    if (
      !activeMapId &&
      location.pathname !== "/" &&
      location.pathname !== "/settings" &&
      location.pathname !== "/about"
    ) {
      navigate("/");
    }
  }, [activeMapId, location.pathname, navigate]);

  const layout = (
    <ThemeProvider theme={selectedTheme}>
      <AppBar position="static" className="TerraLogger-Header">
        <Toolbar disableGutters>
          <img
            src={Icon}
            alt="Terra-Logger Icon"
            style={{
              display: "inline",
              padding: "0.5rem",
              marginRight: "2rem",
              width: "4rem",
              height: "4rem",
            }}
          />
          <Typography
            variant="h4"
            noWrap
            component="h4"
            sx={{ fontFamily: "KaushanScript" }}
          >
            Terra-Logger. Azgaar&apos;s Fantasy Map Generator to structured
            Markdown.
          </Typography>
        </Toolbar>
      </AppBar>
      <Container maxWidth="xl" className="pageBody">
        <Grid container spacing={2}>
          <Grid size={3}>
            <ContentMain className="Navigation">
              <MainNav mapsList={mapsList} />
            </ContentMain>
          </Grid>
          <Grid size={9}>
            <ContentMain className="Content">
              <NavTrail />
              <div className="contentBody">
                <Outlet
                  context={{
                    Theme: selectedTheme,
                    mapsList,
                    setThemeName,
                    reloadMapsList,
                  }}
                />
              </div>
            </ContentMain>
          </Grid>
        </Grid>
        <ToastContainer
          position="bottom-left"
          autoClose={10000}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="colored"
        />
        <ProdAnalytics />
      </Container>
    </ThemeProvider>
  );
  return <MapIconProvider map={iconMap}>{layout}</MapIconProvider>;
}

export default MainLayout;
