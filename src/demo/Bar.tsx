import { useState } from "react";
import { RotateCcw, Code2 } from "lucide-react";
import { reset } from "./store";
import { problem } from "../api";

export function DemoBar() {
  const [busy, setBusy] = useState(false);
  return (
    <div className="portfolio-bar">
      <strong>{document.title} demo</strong>
      <span>Saved in this browser only</span>
      <button
        disabled={busy}
        onClick={async () => {
          if (!confirm("Reset this demo and remove your local changes?"))
            return;
          setBusy(true);
          try {
            await reset();
            location.replace(import.meta.env.BASE_URL);
          } catch (error) {
            problem(error);
            setBusy(false);
          }
        }}
      >
        <RotateCcw />
        Reset
      </button>
      <a
        href="https://github.com/tim956354-tech/vaultora"
        target="_blank"
        rel="noreferrer"
      >
        <Code2 />
        Code
      </a>
    </div>
  );
}
