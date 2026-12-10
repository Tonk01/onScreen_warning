"use client";

import { useState, useMemo } from "react";
import { Line } from "@/types/lines";

interface LineSidebarProps {
    lines: Line[];
    favoriteLines: string[];
    toggleFavorite: (lineId: string) => void;
}

export default function LineSidebar({
    lines,
    favoriteLines,
    toggleFavorite,
}: LineSidebarProps) {

    const [lineSearch, setLineSearch] = useState("");

    /* Retrives favorite line objects */
    const favoriteLineDetails = useMemo(() => {
        return lines.filter((line) => favoriteLines.includes(line.id))
            .sort((a, b) => a.publicCode.localeCompare(b.publicCode, "nb", { numeric: true }) || a.name.localeCompare(b.name, "nb"));
    }, [lines, favoriteLines]);


    /* Progressive line search */
    const filteredLines = useMemo(() => {
        const query = lineSearch.trim().toLowerCase();

        if (!query) {
            return [];
        }

        return lines
            .filter((line) => {
                return line.publicCode.toLowerCase().startsWith(query)
            })
            .sort((a, b) => {
                const aExact = a.publicCode.toLowerCase() === query;
                const bExact = b.publicCode.toLowerCase() === query;

                if (aExact !== bExact) {
                    return aExact ? -1 : 1;
                }

                return (
                    a.publicCode.localeCompare(b.publicCode, "nb", {
                        numeric: true,
                    }) || a.name.localeCompare(b.name, "nb")
                );
            });
    }, [lines, lineSearch]);


    return (
        <aside className="line-sidebar">

            {/* line search input */}
            <input
                type="text"
                placeholder="Søk etter linje..."
                value={lineSearch}
                onChange={(e) => setLineSearch(e.target.value)}
                aria-label="Søk etter linje"
            />

            {/* line search results */}
            <div>
                {filteredLines.map((line) => (
                    <div key={line.id}>
                        <strong>{line.publicCode}</strong> - {line.name}

                        <button
                            type="button"
                            onClick={() => toggleFavorite(line.id)}
                            aria-pressed={favoriteLines.includes(line.id)}
                            aria-label={favoriteLines.includes(line.id) ? "Fjern favoritt" : "Legg til favoritt"}
                        >
                            {favoriteLines.includes(line.id) ? "★" : "☆"}
                        </button>
                    </div>
                ))}
                <p>Antall treff: {filteredLines.length} </p>
            </div>

            {/* Favorite lines */}
            <div>
                <h2> Mine Favoritt linjer ({favoriteLineDetails.length}) </h2>

                {favoriteLineDetails.length === 0 && (
                    <p> Ingen favorittlinjer valgt</p>
                )}

                {favoriteLineDetails.map((line) => (
                    <div key={line.id}>
                        <strong>{line.publicCode}</strong> - {line.name}

                        <button
                            type="button"
                            onClick={() => toggleFavorite(line.id)}
                            aria-label={`Fjern ${line.publicCode} ${line.name} fra favoritter`}
                        >
                            ★
                        </button>
                    </div>
                ))}
            </div>
        </aside>
    );
}