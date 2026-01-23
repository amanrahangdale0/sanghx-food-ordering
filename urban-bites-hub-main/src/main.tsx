import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { ErrorBoundary } from "./components/system/ErrorBoundary";

// Enable full stack trace logging for debugging runtime errors
window.addEventListener("error", (event) => {
  console.error("🔥 GLOBAL ERROR DETECTED");
  console.error("Message:", event.message);
  console.error("File:", event.filename);
  console.error("Line:", event.lineno);
  console.error("Column:", event.colno);
  if (event.error?.stack) {
    console.error("Stack Trace:");
    console.error(event.error.stack);
  }
  // Do NOT prevent propagation - let React ErrorBoundary handle it
});

// Also catch unhandled promise rejections
window.addEventListener("unhandledrejection", (event) => {
  console.error("🔥 UNHANDLED PROMISE REJECTION");
  console.error("Reason:", event.reason);
  if (event.reason?.stack) {
    console.error("Stack:", event.reason.stack);
  }
});

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
