import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadHostedNetwork } from "./midnight/network-config";
import "./index.css";

// Read the app's published network config (if any) before any module reads
// ./midnight/local-network.ts, then start the app.
await loadHostedNetwork();
const { App } = await import("./App");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
