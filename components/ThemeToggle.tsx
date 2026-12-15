"use client";

import { useTheme } from "@/context/ThemeContext";
import { Moon, Sun, Monitor } from "lucide-react";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";

export const ThemeToggle = () => {
    const { theme, setTheme } = useTheme();
    // Libellés traduits (info-bulle + nom accessible) de chaque bouton de thème
    const t = useTranslations("shared.theme");
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) return null;

    return (
        <div role="group" aria-label={t("group")} className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-full border border-gray-200 dark:border-gray-700">
            <button
                onClick={() => setTheme("light")}
                className={`p-1.5 rounded-full transition-all ${theme === "light"
                        ? "bg-white text-yellow-500 shadow-sm"
                        : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    }`}
                title={t("light")}
                aria-label={t("light")}
                aria-pressed={theme === "light"}
            >
                <Sun size={16} aria-hidden="true" />
            </button>
            <button
                onClick={() => setTheme("system")}
                className={`p-1.5 rounded-full transition-all ${theme === "system"
                        ? "bg-white dark:bg-gray-700 text-blue-500 shadow-sm"
                        : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    }`}
                title={t("system")}
                aria-label={t("system")}
                aria-pressed={theme === "system"}
            >
                <Monitor size={16} aria-hidden="true" />
            </button>
            <button
                onClick={() => setTheme("dark")}
                className={`p-1.5 rounded-full transition-all ${theme === "dark"
                        ? "bg-gray-700 text-purple-400 shadow-sm"
                        : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    }`}
                title={t("dark")}
                aria-label={t("dark")}
                aria-pressed={theme === "dark"}
            >
                <Moon size={16} aria-hidden="true" />
            </button>
        </div>
    );
};
