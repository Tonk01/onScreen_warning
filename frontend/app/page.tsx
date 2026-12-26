"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { Alert } from "@/types/alert";
import { Line, LinesResponse } from "@/types/lines";
import LineSidebar from "@/components/LineSidebar";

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

/* detect new alerts affecting favorite lines  */
function getNewFavoriteAlerts(
  previousAlerts: Alert[],
  currentAlerts: Alert[],
  favoriteLines: string[]
): Alert[] {
  const previousIds = new Set(previousAlerts.map((alert) => alert.id));

  return currentAlerts.filter((alert) => 
    alert.status === "open" && 
    !previousIds.has(alert.id) && 
    alert.affects.lines.some((lineId) => 
      favoriteLines.includes(lineId)
    )
  );
}

/* Variables  */
export default function Home() {

  /* Alert & View variables */
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [view, setView] = useState<"favorites" | "active" | "dismissed">("active");
  const [dismissedAlertIds, setDismissedAlerts] = useState<string[]>([]);
  const [alertSearch, setAlertSearch] = useState("");

  /* Storage variables */
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  /* Loading variables */
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showLoading, setShowLoading] = useState(false);

  /* Lines variables */
  const [lines, setLines] = useState<Line[]>([]);
  const [favoriteLines, setFavoriteLines] = useState<string[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);

  /* Notification tracking */
  const previousAlertsRef = useRef<Alert[] | null>(null);
  const notifiedAlertRef = useRef<Set<String> | null>(null);
  const [alertsLoaded, setAlertsLoaded] = useState(false);
  const [linesLoaded, setLinesLoaded] = useState(false);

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


  /* Save dismissed alerts */
  useEffect(() => {
    if (!storageLoaded) {
      return;
    }
    localStorage.setItem("dismissedAlerts", JSON.stringify(dismissedAlertIds));
  }, [dismissedAlertIds, storageLoaded]);

  /* delay loading indicator */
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

  /* Fetch alerts */
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const controller = new AbortController();

    async function fetchAlerts() {
      try {
        const response = await fetch("http://127.0.0.1:8000/alerts", {
          signal: controller.signal,
          cache: "no-store",
        });
      
        if (!response.ok) {
          throw new Error("Failed to fetch alerts");
        }

        const lastModified = response.headers.get("Last-Modified");
        const data: Alert[] = await response.json();

        if(!controller.signal.aborted) {
          setAlerts(data);
          setLastUpdated(lastModified);
          setAlertsLoaded(true);
        }
      } catch (error) {
        if(!controller.signal.aborted) {
          console.error("Error fetching alerts:", error);
        }
      } finally {
        if(!controller.signal.aborted) {
          setLoading(false);
          timeoutId = setTimeout(fetchAlerts, 120000);
        }
      }
    }

    fetchAlerts();

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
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
        setLinesLoaded(true);
      })
      .catch((error) => {
        console.error("Error fetching lines:", error);
      });
  }, []);

  /* Valid line IDs */
  const validLineIds = useMemo(() => {
    return new Set(lines.map((line) => line.id));
  }, [lines]);

  /* Validate favorite line IDs */
  const validateFavoriteLines = useMemo(() => {
    return favoriteLines.filter((id) => validLineIds.has(id));
  }, [favoriteLines, validLineIds])

  /* Detect new favorite alerts */
  useEffect(() => {
    if (!alertsLoaded || !linesLoaded || !favoritesLoaded) {
      return;
    }

    /* Load notification history */
    if (notifiedAlertRef.current === null) {
      const ids = new Set<string>();

      try {
        const stored = localStorage.getItem("notifiedAlertIds");
        const parsed = JSON.parse(stored || "[]");

        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            if (typeof id === "string") {
              ids.add
            }
          })
        }
      } catch (error) {
        console.error("Failed to load notification history", error)
      }
      notifiedAlertRef.current = ids;
    }

    /* establishing initial baseline */
    if (previousAlertsRef.current === null) {
      previousAlertsRef.current = alerts;
      return;
    }

    const newFavoriteAlerts = getNewFavoriteAlerts(
      previousAlertsRef.current,
      alerts,
      validateFavoriteLines,
    );
    
    previousAlertsRef.current = alerts;

    /* preventing duplicate notifications */
    const notifiedIds = notifiedAlertRef.current;

    for (const alert of newFavoriteAlerts) {
      if (notifiedIds.has(alert.id)) {
        continue;
      }
      console.log("New favorite alerts: ", newFavoriteAlerts);
      notifiedIds.add(alert.id);

      try {
        localStorage.setItem("notifiedAlertIds", JSON.stringify([...notifiedIds]));
      } catch (error) {
        console.error("Failed to save notification history", error);
      }
    }

  }, [alerts, validateFavoriteLines, alertsLoaded, linesLoaded, favoritesLoaded]);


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
  const favoriteAlerts = activeAlerts.filter((alert) => 
    alert.affects.lines.some((lineId) => 
      validateFavoriteLines.includes(lineId)
    )
  );

  const displayedAlerts = 
    view === "favorites" ? favoriteAlerts 
    : view === "active" 
    ? activeAlerts : dismissedAlerts;

    /* Alert search */
    const filteredAlerts = useMemo(() => {
      const query = alertSearch.trim().toLowerCase();

      if(!query) {
        return displayedAlerts;
      }

      return displayedAlerts.filter((alert) => {
        const affectedLines = lines.filter((line) => 
          alert.affects.lines.includes(line.id)
        );

        return (
          alert.summary?.toLowerCase().includes(query) ||
          alert.description?.toLowerCase().includes(query) ||
          affectedLines.some((line) => line.publicCode.toLowerCase().startsWith(query)
          ) ||
          getAffectedLines(alert).some((code) => 
          code.toLowerCase().startsWith(query))
        );
      });
    }, [displayedAlerts, alertSearch, lines]);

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

  /* Toggle favorite line */
  const toggleFavorite = (lineId: string) => {
    setFavoriteLines((previous) => {
      if (previous.includes(lineId)) {
        return previous.filter((id) => id !== lineId);
      }

      if (!validLineIds.has(lineId)) {
        return previous
      }

      return [...previous, lineId];
    });
  };

  /* Temporary notification test */
function testFavoriteNotification() {
  const favoriteId = validateFavoriteLines[0];
  const existingAlert = alerts[0];

  if (!favoriteId || !existingAlert) {
    console.log("Test requires a favorite and an existing alert.");
    return;
  }

  const testAlert: Alert = {
    ...existingAlert,
    id: `id: "TEST:SituationNumber:001",`,
    status: "open",
    summary: "Test notification",
    description: "Simulated alert for notification testing.",
    affects: {
      lines: [favoriteId],
      stops: [],
      journeys: [],
    },
  };

  setAlerts((previous) => {
  if (previous.some((alert) => alert.id === testAlert.id)) {
    return previous;
  }

  return [...previous, testAlert];
});
}

  /* Main page */
  return (
    <main>
      <h1> OnScreen </h1>

      <div className="dashboard-layout">
        {/* Line search and favorites */}
        <LineSidebar
          lines={lines}
          favoriteLines={validateFavoriteLines}
          toggleFavorite={toggleFavorite}
        />

        {/* Alert view */}
        <section className="alert-view">
          {lastUpdated && (
            <p>
              Sist oppdatert: {formatDateTime(lastUpdated)}
            </p>
          )}

          <div className="view-switcher">

            <button
              type="button"
              className={view === "favorites" ? "selected" : ""}
              onClick={() => setView("favorites")}>
              Mine ★ meldinger
            </button>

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
              Avviste meldinger
            </button>

            <button type="button" onClick={testFavoriteNotification}>
              Test notification
            </button>
          </div>

          {/* Alert search */}
          <input
            type="text"
            placeholder="Søk i trafikkmeldinger..."
            value={alertSearch}
            onChange={(e) => setAlertSearch(e.target.value)}
            aria-label="Søk i trafikkmeldinger"          
          />

          {showLoading && <p> Henter trafikkmeldinger... </p>}
          {error && <p role="alert">{error}</p>}

          {!loading && !error && displayedAlerts.length === 0 && (
            <p>
              {view === "favorites" ? "Ingen meldinger for dine linjer" 
              : view === "active" ? "Ingen aktive trafikkmeldinger" 
              : "Ingen avviste trafikkmeldinger."}
            </p>
          )}

          {filteredAlerts.map((alert) => {
            const lines = [...new Set(getAffectedLines(alert))];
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

                    {view !== "dismissed" ? (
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
        </section>
      </div>
    </main>
  );
}
