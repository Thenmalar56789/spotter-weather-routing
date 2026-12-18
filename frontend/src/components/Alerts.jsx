import { useMemo, useState, useEffect } from "react";

function Alerts({ routes = [] }) {
    const [selectedAlert, setSelectedAlert] = useState(null);
    const [filter, setFilter] = useState("All");
    const [showHistory, setShowHistory] = useState(false);

    const [acknowledged, setAcknowledged] = useState(() => {
        try {
            return JSON.parse(
                localStorage.getItem("spotter_acknowledged_alerts") || "[]"
            );
        } catch {
            return [];
        }
    });

    const [notificationsEnabled, setNotificationsEnabled] = useState(
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
    );

    const getRisk = (checkpoint) => {
        if (typeof checkpoint.risk === "string") {
            return checkpoint.risk;
        }

        return checkpoint.risk?.risk_level || "Unknown";
    };

    // GENERATE WEATHER ALERTS
    const alerts = useMemo(() => {
        const generatedAlerts = [];

        routes.forEach((route, routeIndex) => {
            (route.checkpoints || []).forEach((checkpoint, index) => {
                const weather = checkpoint.weather || {};
                const overallRisk = getRisk(checkpoint);

                const checkpointNumber =
                    checkpoint.checkpoint_id ?? index + 1;

                const common = {
                    id: `${route.id || routeIndex}-${checkpointNumber}`,
                    routeIndex,
                    routeId: route.id,
                    routeName: route.name || `Route ${routeIndex + 1}`,
                    checkpointIndex: index,
                    checkpointId: checkpointNumber,
                    distance:
                        checkpoint.distance_from_origin_miles ?? 0,
                    weather,
                    risk: checkpoint.risk || {},
                    overallRisk,
                    timestamp:
                        weather.forecast_time ||
                        weather.arrival_time ||
                        null
                };

                if (overallRisk === "No Travel") {
                    generatedAlerts.push({
                        ...common,
                        type: "No Travel",
                        severity: "Critical",
                        title: "No Travel Condition",
                        message: "Dangerous weather conditions detected."
                    });
                } else if (overallRisk === "Severe") {
                    generatedAlerts.push({
                        ...common,
                        type: "Severe Weather",
                        severity: "Critical",
                        title: "Severe Weather Warning",
                        message: "Severe weather conditions detected."
                    });
                } else if (overallRisk === "High") {
                    generatedAlerts.push({
                        ...common,
                        type: "Weather Risk",
                        severity: "High",
                        title: "High Weather Risk",
                        message: "High-risk weather conditions detected."
                    });
                }

                const wind = Number(
                    weather.wind_speed_mph ??
                    (weather.wind_speed_kmh != null
                        ? weather.wind_speed_kmh * 0.621371
                        : 0)
                );

                const rain = Number(
                    weather.rain_inches ??
                    (weather.rain_mm != null
                        ? weather.rain_mm / 25.4
                        : 0)
                );

                const snow = Number(
                    weather.snowfall_inches ??
                    (weather.snowfall_cm != null
                        ? weather.snowfall_cm / 2.54
                        : 0)
                );

                if (wind >= 45) {
                    generatedAlerts.push({
                        ...common,
                        type: "High Wind",
                        severity: wind >= 55 ? "Critical" : "High",
                        title: "High Wind Warning",
                        message: `Wind speed is ${wind.toFixed(1)} mph.`
                    });
                }

                if (rain >= 0.25) {
                    generatedAlerts.push({
                        ...common,
                        type: "Heavy Rain",
                        severity: rain >= 0.5 ? "Critical" : "High",
                        title: "Heavy Rain Warning",
                        message: `Rainfall is ${rain.toFixed(2)} inches.`
                    });
                }

                if (snow >= 1) {
                    generatedAlerts.push({
                        ...common,
                        type: "Heavy Snowfall",
                        severity: snow >= 2 ? "Critical" : "High",
                        title: "Heavy Snowfall Warning",
                        message: `Snowfall is ${snow.toFixed(2)} inches.`
                    });
                }
            });
        });

        return generatedAlerts;
    }, [routes]);

    // SAVE ACKNOWLEDGED ALERTS
    useEffect(() => {
        localStorage.setItem(
            "spotter_acknowledged_alerts",
            JSON.stringify(acknowledged)
        );
    }, [acknowledged]);

    const severityColors = {
        Critical: "#dc2626",
        High: "#ea580c",
        Moderate: "#eab308"
    };

    const alertKey = alert => `${alert.id}-${alert.type}`;

    const isAcknowledged = alert =>
        acknowledged.includes(alertKey(alert));

    // ACKNOWLEDGE ALERT
    const acknowledgeAlert = alert => {
        const key = alertKey(alert);

        if (!acknowledged.includes(key)) {
            setAcknowledged(previous => [...previous, key]);
        }
    };

    // VIEW ALERT ON MAP
    const viewOnMap = alert => {
        window.dispatchEvent(
            new CustomEvent("spotter-view-alert", {
                detail: alert
            })
        );
    };

    // BROWSER NOTIFICATIONS
    const enableNotifications = async () => {
        if (!("Notification" in window)) {
            window.alert("Browser notifications are not supported.");
            return;
        }

        const permission = await Notification.requestPermission();

        if (permission === "granted") {
            setNotificationsEnabled(true);

            new Notification("Spotter Notifications Enabled", {
                body: "Browser notifications are now enabled."
            });
        } else {
            setNotificationsEnabled(false);
        }
    };

    // FILTER ALERTS
    const filteredAlerts = alerts.filter(alert => {
        const acknowledgedStatus = isAcknowledged(alert);

        if (showHistory && !acknowledgedStatus) return false;
        if (!showHistory && acknowledgedStatus) return false;

        if (filter === "All") return true;

        return alert.severity === filter;
    });

    // SUMMARY COUNTS
    const criticalCount = alerts.filter(
        alert => alert.severity === "Critical" && !isAcknowledged(alert)
    ).length;

    const highCount = alerts.filter(
        alert => alert.severity === "High" && !isAcknowledged(alert)
    ).length;

    const activeCount = alerts.filter(
        alert => !isAcknowledged(alert)
    ).length;

    const formatTimestamp = timestamp => {
        if (!timestamp) return "Time unavailable";

        const date = new Date(timestamp);

        return Number.isNaN(date.getTime())
            ? timestamp
            : date.toLocaleString();
    };

    return (
        <div style={styles.page}>

            {/* HEADER */}
            <header style={styles.header}>
                <h1>Alerts & Notifications</h1>
                <p>
                    Monitor weather warnings and potentially unsafe
                    conditions along your planned routes.
                </p>
            </header>

            {/* SUMMARY */}
            <div style={styles.summaryGrid}>
                <div style={styles.summaryCard}>
                    <span>Active Alerts</span>
                    <strong>{activeCount}</strong>
                </div>

                <div style={styles.summaryCard}>
                    <span>Critical Alerts</span>
                    <strong style={{ color: "#dc2626" }}>
                        {criticalCount}
                    </strong>
                </div>

                <div style={styles.summaryCard}>
                    <span>High Priority</span>
                    <strong style={{ color: "#ea580c" }}>
                        {highCount}
                    </strong>
                </div>

                <div style={styles.summaryCard}>
                    <span>Routes Analysed</span>
                    <strong>{routes.length}</strong>
                </div>
            </div>

            {/* ACTIONS */}
            <div style={styles.actions}>
                <button
                    style={styles.notificationButton}
                    onClick={enableNotifications}
                >
                    {notificationsEnabled
                        ? "✓ Notifications Enabled"
                        : "Enable Notifications"}
                </button>

                <button
                    style={styles.historyButton}
                    onClick={() => {
                        setShowHistory(!showHistory);
                        setSelectedAlert(null);
                    }}
                >
                    {showHistory
                        ? "View Active Alerts"
                        : "View Alert History"}
                </button>
            </div>

            {/* FILTERS */}
            <div style={styles.filterBar}>
                <h2>
                    {showHistory
                        ? "Acknowledged Alerts"
                        : "Active Alerts"}
                </h2>

                <div style={styles.filters}>
                    {["All", "Critical", "High"].map(item => (
                        <button
                            key={item}
                            onClick={() => setFilter(item)}
                            style={{
                                ...styles.filterButton,
                                ...(filter === item
                                    ? styles.activeFilter
                                    : {})
                            }}
                        >
                            {item}
                        </button>
                    ))}
                </div>
            </div>

            {/* ALERT LIST */}
            <div style={styles.alertList}>
                {filteredAlerts.length === 0 ? (
                    <div style={styles.emptyState}>
                        <div style={styles.emptyIcon}>✓</div>

                        <h2>
                            {showHistory
                                ? "No Alert History"
                                : "No Active Alerts"}
                        </h2>

                        <p>
                            {routes.length
                                ? "No weather alerts are currently active."
                                : "Generate a trip in Trip Planner to receive weather alerts."}
                        </p>
                    </div>
                ) : (
                    filteredAlerts.map(alert => (
                        <div
                            key={alertKey(alert)}
                            style={{
                                ...styles.alertCard,
                                borderLeft: `5px solid ${
                                    severityColors[alert.severity]
                                }`
                            }}
                        >
                            <div
                                style={styles.alertContent}
                                onClick={() => setSelectedAlert(alert)}
                            >
                                <div style={styles.alertTop}>
                                    <div>
                                        <h3>{alert.title}</h3>
                                        <p>{alert.message}</p>
                                    </div>

                                    <span
                                        style={{
                                            ...styles.badge,
                                            background:
                                                severityColors[alert.severity]
                                        }}
                                    >
                                        {alert.severity}
                                    </span>
                                </div>

                                <div style={styles.alertMeta}>
                                    <span>{alert.routeName}</span>

                                    <span>
                                        Checkpoint {alert.checkpointId}
                                    </span>

                                    <span>
                                        {Number(alert.distance).toFixed(1)} miles
                                    </span>

                                    <span>
                                        {formatTimestamp(alert.timestamp)}
                                    </span>
                                </div>
                            </div>

                            <div style={styles.cardActions}>
                                {!showHistory ? (
                                    <>
                                        <button
                                            style={styles.viewMapButton}
                                            onClick={() => viewOnMap(alert)}
                                        >
                                            View on Map
                                        </button>

                                        <button
                                            style={styles.acknowledgeButton}
                                            onClick={() => acknowledgeAlert(alert)}
                                        >
                                            Acknowledge
                                        </button>
                                    </>
                                ) : (
                                    <span style={styles.acknowledgedLabel}>
                                        ✓ Acknowledged
                                    </span>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* ALERT DETAILS */}
            <div style={styles.bottomPanel}>
                <div style={styles.panelTab}>
                    Alert Details
                </div>

                <div style={styles.panelContent}>
                    {selectedAlert ? (
                        <div style={styles.detailsGrid}>
                            <div>
                                <small>Alert</small>
                                <strong>{selectedAlert.title}</strong>
                            </div>

                            <div>
                                <small>Severity</small>
                                <strong
                                    style={{
                                        color:
                                            severityColors[selectedAlert.severity]
                                    }}
                                >
                                    {selectedAlert.severity}
                                </strong>
                            </div>

                            <div>
                                <small>Route</small>
                                <strong>{selectedAlert.routeName}</strong>
                            </div>

                            <div>
                                <small>Checkpoint</small>
                                <strong>{selectedAlert.checkpointId}</strong>
                            </div>

                            <div>
                                <small>Distance</small>
                                <strong>
                                    {Number(selectedAlert.distance).toFixed(1)} miles
                                </strong>
                            </div>

                            <button
                                style={styles.viewMapButton}
                                onClick={() => viewOnMap(selectedAlert)}
                            >
                                View on Map
                            </button>
                        </div>
                    ) : (
                        <div style={styles.noSelection}>
                            Select an alert above to view its details.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

const styles = {
    page: {
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: "#f8fafc"
    },

    header: {
        flexShrink: 0,
        textAlign: "center",
        padding: "20px 15px 15px"
    },

    summaryGrid: {
        flexShrink: 0,
        display: "grid",
        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
        gap: "15px",
        padding: "10px 25px"
    },

    summaryCard: {
        background: "white",
        border: "1px solid #e2e8f0",
        borderRadius: "10px",
        padding: "17px",
        display: "flex",
        flexDirection: "column",
        gap: "9px",
        textAlign: "center"
    },

    actions: {
        display: "flex",
        justifyContent: "flex-end",
        gap: "10px",
        padding: "10px 25px"
    },

    notificationButton: {
        padding: "9px 14px",
        background: "#2563eb",
        color: "white",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer"
    },

    historyButton: {
        padding: "9px 14px",
        background: "white",
        border: "1px solid #cbd5e1",
        borderRadius: "6px",
        cursor: "pointer"
    },

    filterBar: {
        flexShrink: 0,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "10px 25px"
    },

    filters: {
        display: "flex",
        gap: "8px"
    },

    filterButton: {
        padding: "8px 15px",
        border: "1px solid #cbd5e1",
        borderRadius: "6px",
        background: "white",
        cursor: "pointer"
    },

    activeFilter: {
        background: "#2563eb",
        color: "white",
        borderColor: "#2563eb"
    },

    alertList: {
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        padding: "5px 25px 15px"
    },

    alertCard: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "15px",
        padding: "17px 20px",
        marginBottom: "12px",
        borderRadius: "9px",
        border: "1px solid #e2e8f0",
        background: "white"
    },

    alertContent: {
        flex: 1,
        cursor: "pointer"
    },

    alertTop: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "15px"
    },

    badge: {
        color: "white",
        padding: "6px 11px",
        borderRadius: "5px",
        fontSize: "11px",
        fontWeight: "bold",
        whiteSpace: "nowrap"
    },

    alertMeta: {
        display: "flex",
        flexWrap: "wrap",
        gap: "20px",
        marginTop: "12px",
        color: "#64748b",
        fontSize: "12px"
    },

    cardActions: {
        display: "flex",
        gap: "8px",
        flexWrap: "wrap"
    },

    viewMapButton: {
        padding: "9px 13px",
        background: "#2563eb",
        color: "white",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer",
        whiteSpace: "nowrap"
    },

    acknowledgeButton: {
        padding: "9px 13px",
        background: "#16a34a",
        color: "white",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer",
        whiteSpace: "nowrap"
    },

    acknowledgedLabel: {
        color: "#16a34a",
        fontSize: "12px",
        fontWeight: "bold"
    },

    emptyState: {
        textAlign: "center",
        padding: "35px 15px",
        background: "white",
        borderRadius: "10px",
        border: "1px solid #e2e8f0"
    },

    emptyIcon: {
        fontSize: "35px",
        color: "#16a34a"
    },

    bottomPanel: {
        height: "175px",
        flexShrink: 0,
        background: "white",
        borderTop: "1px solid #e2e8f0",
        boxShadow: "0 -3px 12px rgba(0,0,0,0.06)",
        display: "flex",
        flexDirection: "column"
    },

    panelTab: {
        padding: "12px 22px",
        color: "#2563eb",
        fontWeight: "bold",
        borderBottom: "1px solid #e2e8f0"
    },

    panelContent: {
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        padding: "12px 22px"
    },

    detailsGrid: {
        display: "grid",
        gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
        gap: "15px"
    },

    noSelection: {
        color: "#64748b",
        textAlign: "center",
        padding: "15px"
    }
};

export default Alerts;
