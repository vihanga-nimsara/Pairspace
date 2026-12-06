import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/globals.css";
import App from "./App";
import { AppIntro } from "./components/AppIntro";

function Root() {
  const [intro, setIntro] = useState(true);
  return (
    <>
      <App />
      {intro ? <AppIntro onDone={() => setIntro(false)} /> : null}
    </>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("#root missing from index.html");

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
