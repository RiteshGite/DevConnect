import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const storageKey = "devconnect-theme";

function applyTheme(mode) {
  const root = document.documentElement;
  root.dataset.mode = mode;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(root).getPropertyValue("--color-base-200").trim();
}

export default function ThemeToggle() {
  const [mode, setMode] = useState(() => document.documentElement.dataset.mode);

  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function syncTheme() {
      let saved;
      try {
        saved = localStorage.getItem(storageKey);
      } catch {
        return;
      }
      const next = saved === "dark" || saved === "light" ? saved : system.matches ? "dark" : "light";
      applyTheme(next);
      setMode(next);
    }
    applyTheme(document.documentElement.dataset.mode);
    system.addEventListener("change", syncTheme);
    window.addEventListener("storage", syncTheme);
    return () => {
      system.removeEventListener("change", syncTheme);
      window.removeEventListener("storage", syncTheme);
    };
  }, []);

  const next = mode === "dark" ? "light" : "dark";
  const label = `Switch to ${next} mode`;
  function toggle() {
    applyTheme(next);
    setMode(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // The selection still applies to the current page when storage is blocked.
    }
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle} title={label} aria-label={label}>
      {mode === "dark" ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
