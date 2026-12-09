"use client";

import { useEffect, useState, useMemo } from "react";
import { Alert } from "@/types/alert";
import { Line, LinesResponse } from "@/types/lines";
import { startListeningForInstantNavigationCookie } from "next/dist/client/components/segment-cache/navigation-testing-lock";

/* Helper functions */
function formatDateTime(value: string | null): string {
  if (!value) {
    return "N/A";
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function getAffectedLines(alert: Alert): string[] {
  if (alert.affects.lines.length > 0) {
    return [
        ...new Set(
          alert.affects.lines.map((line) => line.split(":").pop())
          .filter((line): line is string => Boolean(line))
      ),
    ];
  }

  return [
    ...new Set(
      alert.affects.journeys.map((journey) => {
        const journeyId = journey.split(":").pop();

        if (!journeyId) {
          return null;
        }

        return journeyId.split("-")[0];
        })
        .filter((line): line is string => Boolean(line))
      ),
    ];
  }

/* Variables  */
export default function Home() {

      /* Alert & View variables */ 
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [view, setView]  = useState<"active" | "dismissed">("active");
  const [dismissedAlertIds, setDismissedAlerts] = useState<string[]>([]);

    /* Storage variables */
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

    /* Loading variables */
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showLoading, setShowLoading] = useState(false);

    /* Lines variables */
  const [lines, setLines] = useState<Line[]>([]);
  const [lineSearch, setLineSearch] = useState("");
  const [favoriteLines, setFavoriteLines] = useState<string[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);

/* Load dismissed alerts */
  useEffect(() => {
    const storedDismissed = localStorage.getItem("dismissedAlerts");

    if (storedDismissed) {
      try {
        const parsed = JSON.parse(storedDismissed);

        if (Array.isArray(parsed)) {
          setDismissedAlerts(parsed);
        }
      } catch {
        localStorage.removeItem("dismissedAlerts");
      }
    }

    setStorageLoaded(true);
  }, []);

  useEffect(() => {
    if (!loading || alerts.length > 0) {
      setShowLoading(false);
      return
    }
    const timeout = setTimeout(() => {
      setShowLoading(true);
    }, 500);

    return () => clearTimeout(timeout);
  }, [loading, alerts.length]);

/* Save dismissed alerts */
 useEffect(() => {
  if (!storageLoaded) {
    return;
  }
  localStorage.setItem("dismissedAlerts", JSON.stringify(dismissedAlertIds));
 }, [dismissedAlertIds, storageLoaded]);

/* Fetch alerts */
  useEffect(() => {
    fetch("http://127.0.0.1:8000/alerts")
    .then((response) => {
      const lastModified = response.headers.get("Last-Modified");

      setLastUpdated(lastModified);
      return response.json();
  })
    .then((data) => setAlerts(data));
  }, []);

useEffect(() => {
  fetch("http://127.0.0.1:8000/lines")
  .then((response) => {
    if (!response.ok) {
      throw new Error("Failed to fetch lines");
    }

    return response.json();
  })
  .then((data: LinesResponse) => {
    setLines(data.lines);
  })
  .catch((error) => {
    console.error("Error fetching lines:", error);
  });
}, []);

/* Alert actions */
  function dismissAlerts(alertId: string) {
    setDismissedAlerts((current) => [...current, alertId]);
    setExpandedAlertId(null);
  }

  function restoreAlert(alertId: string) {
    setDismissedAlerts((current) => current.filter((id) => id !== alertId));
    setExpandedAlertId(null);
  }

/* Filter alerts */
  const activeAlerts = alerts.filter((alert) => !dismissedAlertIds.includes(alert.id));
  const dismissedAlerts = alerts.filter((alert) => dismissedAlertIds.includes(alert.id));

  const displayedAlerts = view === "active" ? activeAlerts : dismissedAlerts;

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

/* Toggle favorite line */
const toggleFavorite = (lineId: string) => {
  setFavoriteLines((previous) => {
    if (previous.includes(lineId)) {
      return previous.filter((id) => id !== lineId)
    }

    return [...previous, lineId];
  });
};

/* Retrives favorite line objects */
const favoriteLineDetails = useMemo(() => {
  return lines.filter((line) => favoriteLines.includes(line.id))
  .sort((a, b) => a.publicCode.localeCompare(b.publicCode, "nb", { numeric: true}) || a.name.localeCompare(b.name, "nb"));
}, [lines, favoriteLines]);

/* Load favorite lines from localStorage */
useEffect(() => {
  try {
    const storedFavorites = localStorage.getItem("favoriteLines");

    if (storedFavorites) {
      const parsed = JSON.parse(storedFavorites);

      if (
        Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
          setFavoriteLines(parsed);
        }
    }
  } catch (error) {
    console.error("Failed to load favorites", error);
  } finally {
    setFavoritesLoaded(true);
  }
}, []);

/* Persist favorite lines */
useEffect(() => {
  if (!favoritesLoaded) {
    return;
  }

  try {
    localStorage.setItem("favoriteLines", JSON.stringify(favoriteLines));
  } catch (error) {
    console.error("Failed to save favorites", error);
  }
}, [favoriteLines, favoritesLoaded]);


/* Main page */
  return (
      <main>
        <h1> OnScreen </h1>

        {lastUpdated && (
          <p>
           Sist oppdatert: {formatDateTime(lastUpdated)}
          </p>
        )}
      
        <div className="view-switcher">
          <button 
            type="button"
            className={view === "active" ? "selected" : ""}
              onClick={() => setView("active")}>
              Aktive meldinger
          </button>

          <button 
            type="button"
            className={view === "dismissed" ? "selected" : ""}
            onClick={() => setView("dismissed")}>
            Aviste meldinger
          </button>
        </div>

       {showLoading && <p> Henter trafikkmeldinger... </p>}
       {error && <p role="alert">{error}</p>}

       {!loading && !error && displayedAlerts.length === 0 && (
        <p>
          {view === "active" ? "Ingen aktive trafikkmeldinger" : "Ingen avviste trafikkmeldinger."}
        </p>
       )}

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
              aria-pressed = {favoriteLines.includes(line.id)}
              aria-label = {favoriteLines.includes(line.id) ? "Fjern favoritt" : "Legg til favoritt"}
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
              aria-label = {`Fjern ${line.publicCode} ${line.name} fra favoritter`}
            >
              ★
            </button>
          </div>
        ))}
      </div>

        {displayedAlerts.map((alert) => {
          const lines = [...new Set(getAffectedLines(alert))];
          const message = alert.description || alert.summary;
          const isExpanded = expandedAlertId === alert.id;

          return (
            <article className="alert-card" key={alert.id}>

              {/* Compact card */}
              <button
              className="alert-card-header"
              type="button"
              aria-expanded={isExpanded} 
              onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
              >
                <div className="alert-card-info">
                  <p className="alert-lines">
                    {lines.length > 0 ? `Linje: ${lines.join(", ")}` : "Linje ikke oppgitt"}
                  </p>

                  <p className="alert-date">
                    {formatDateTime(alert.start_time)}
                    {" ー "}
                    {alert.end_time ? formatDateTime(alert.end_time) : "Intil videre"}
                  </p>
                </div>

                <span className="alert-expand">
                  {isExpanded ? "Vis mindre ▲" : "Mer informasjon ▼"}
                </span>
              </button>

              {/* Expanded content */}
              {isExpanded && (
                <div className="alert-details">
                  <h3> {alert.summary || "Trafikkmelding"}</h3>

                  <p>
                    {alert.description || "Ingen beskrivelse tingjengelig"}
                  </p>

                  {view === "active" ? (
                    <button
                    type="button"
                    onClick={() => dismissAlerts(alert.id)}>
                      Avvis melding
                    </button>
                  ) : (
                    <button
                    type="button"
                    onClick={() => restoreAlert(alert.id)}
                    >
                      Gjenopprett melding
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </main>
  );
}
