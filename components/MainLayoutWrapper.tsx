"use client";

import { PAGES, PAGE_PREFIXES } from '@/lib/routes';
import { usePathname } from "next/navigation";
import React from "react";

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();

    const shouldHidePadding = pathname?.startsWith(PAGES.bookReader) ||
        pathname?.startsWith(PAGES.admin) ||
        pathname?.startsWith(PAGE_PREFIXES.embed) ||
        (pathname?.startsWith(PAGES.edit) && !pathname?.startsWith(PAGES.editHome));

    return (
        <div
            className={shouldHidePadding ? "" : "pt-[60px] lg:pt-[70px]"}
            style={{ position: 'relative' }}
        >
            {children}
        </div>
    );
}
