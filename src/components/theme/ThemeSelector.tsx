"use client";

import { useEffect, useState } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
import {
  COLOR_THEMES,
  DEFAULT_COLOR_THEME,
  isValidColorTheme,
  type ColorThemeId,
} from "@/domain/themes";

interface ThemeSelectorProps {
  onDarkModeChange?: (isDark: boolean) => void;
}

export function ThemeSelector({ onDarkModeChange }: ThemeSelectorProps) {
  const [colorTheme, setColorTheme] =
    useState<ColorThemeId>(DEFAULT_COLOR_THEME);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const attrTheme = root.getAttribute("data-color-theme");
    const savedColor = window.localStorage.getItem("gatewaymap-color-theme");
    if (isValidColorTheme(savedColor)) {
      setColorTheme(savedColor);
    } else if (isValidColorTheme(attrTheme)) {
      setColorTheme(attrTheme);
    }
    setIsDark(root.classList.contains("dark"));
  }, []);

  const handleSelectColor = (id: ColorThemeId) => {
    setColorTheme(id);
    document.documentElement.setAttribute("data-color-theme", id);
    try {
      window.localStorage.setItem("gatewaymap-color-theme", id);
    } catch {
      // ignore storage error
    }
  };

  const handleToggleDark = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem("gatewaymap-theme", next ? "dark" : "light");
    } catch {
      // ignore storage error
    }
    onDarkModeChange?.(next);
  };

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={handleToggleDark}
        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition"
      >
        <span className="flex items-center gap-2">
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          )}
          <span>{isDark ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด"}</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {isDark ? "Dark" : "Light"}
        </span>
      </button>

      <div className="px-1 space-y-1.5">
        <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <Palette className="w-3 h-3" />
          <span>ธีมสี 2027</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {COLOR_THEMES.map((t) => {
            const active = colorTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectColor(t.id)}
                title={`${t.name} — ${t.tagline}`}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition ${
                  active
                    ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white shadow-xs"
                    : "border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center shadow-xs"
                  style={{
                    background: `linear-gradient(135deg, ${t.swatch}, ${t.accent})`,
                  }}
                >
                  {active && <Check className="w-2.5 h-2.5 text-white" />}
                </span>
                <span className="text-[11px] font-medium truncate">
                  {t.shortName}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
