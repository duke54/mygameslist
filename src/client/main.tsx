import "./fonts";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { CLASSIC } from "./lib/design";
import { startTheme } from "./lib/theme";
import { startWindow } from "./lib/windowSize";

startTheme();
if (CLASSIC) startWindow();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
