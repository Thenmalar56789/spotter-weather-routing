import { useState, useCallback, useEffect } from "react";

import TripPlanner from "./components/TripPlanner";
import MapView from "./components/MapView";
import WeatherRadar from "./components/WeatherRadar";
import RiskAnalysis from "./components/RiskAnalysis";
import Alerts from "./components/Alerts";

const menuItems = [
    { id: "dashboard", icon: "▦", label: "Dashboard" },
    { id: "trip", icon: "⇄", label: "Trip Planner" },
    { id: "map", icon: "▣", label: "Map" },
    { id: "weather", icon: "◉", label: "Weather Radar" },
    { id: "risk", icon: "⚠", label: "Risk Analysis" },
    { id: "alerts", icon: "◷", label: "Alerts" }
];

function App() {
    const [activeSection, setActiveSection] = useState("dashboard");
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const [routes, setRoutes] = useState([]);
    const [origin, setOrigin] = useState(null);
    const [destination, setDestination] = useState(null);
    const [recommendedRoute, setRecommendedRoute] = useState(null);
    const [tripDetails, setTripDetails] = useState(null);

    const [selectedCheckpoint, setSelectedCheckpoint] = useState(null);
    const [bottomTab, setBottomTab] = useState("routes");

    const [alertCheckpoint, setAlertCheckpoint] = useState(null);

    // RECEIVE ALERT NAVIGATION EVENT

    useEffect(() => {
        const handleAlertNavigation = (event) => {
            const alert = event.detail;

            if (!alert) return;

            const route = routes[alert.routeIndex];

            if (!route) return;

            const checkpoint =
                route.checkpoints?.[alert.checkpointIndex];

            if (!checkpoint) return;

            setSelectedCheckpoint({
                ...checkpoint,
                routeName: alert.routeName,
                checkpoint_id: alert.checkpointId,
                alertSeverity: alert.severity,
                alertTitle: alert.title
            });

            setAlertCheckpoint({
                routeIndex: alert.routeIndex,
                checkpointIndex: alert.checkpointIndex,
                routeId: alert.routeId,
                checkpointId: alert.checkpointId
            });

            setBottomTab("checkpoint");
            setActiveSection("map");
        };

        window.addEventListener(
            "spotter-view-alert",
            handleAlertNavigation
        );

        return () => {
            window.removeEventListener(
                "spotter-view-alert",
                handleAlertNavigation
            );
        };
    }, [routes]);

    // GENERATE ROUTES

    const handleRoutesGenerated = useCallback((data) => {
        setRoutes(data.routes || []);
        setOrigin(data.origin);
        setDestination(data.destination);
        setRecommendedRoute(data.recommended_route || null);

        setTripDetails({
            origin: data.trip_details?.origin_name || "Origin",
            destination: data.trip_details?.destination_name || "Destination",
            ...data.trip_details
        });

        setSelectedCheckpoint(null);
        setAlertCheckpoint(null);
        setBottomTab("routes");
        setActiveSection("map");
    }, []);

    // CHECKPOINT SELECTION

    const handleCheckpointSelect = useCallback((checkpoint) => {
        setSelectedCheckpoint(checkpoint);
        setAlertCheckpoint(null);
        setBottomTab("checkpoint");
    }, []);

    const riskColor = (risk) => {
        const colors = {
            Low: "#16a34a",
            Moderate: "#eab308",
            High: "#ea580c",
            Severe: "#dc2626",
            "No Travel": "#7f1d1d"
        };

        return colors[risk] || "#64748b";
    };

    const getRisk = (checkpoint) => {
        if (typeof checkpoint.risk === "string") {
            return checkpoint.risk;
        }

        return checkpoint.risk?.risk_level || "Unknown";
    };

    const isRecommended = (route) => {
        if (!recommendedRoute) return false;

        return (
            route.id === recommendedRoute.id ||
            route.route_id === recommendedRoute.route_id ||
            route.name === recommendedRoute.name
        );
    };

    const totalCheckpoints = routes.reduce(
        (total, route) => total + (route.checkpoints?.length || 0),
        0
    );

    // BOTTOM PANEL

    const renderBottomPanel = () => {
        if (bottomTab === "checkpoint" && selectedCheckpoint) {
            const checkpoint = selectedCheckpoint;
            const weather = checkpoint.weather || {};
            const risk = getRisk(checkpoint);

            return (
                <div style={styles.checkpointGrid}>
                    <div>
                        <h3>Checkpoint {checkpoint.checkpoint_id}</h3>
                        <p>{checkpoint.routeName}</p>

                        {checkpoint.alertTitle && (
                            <span style={styles.alertHighlight}>
                                ⚠ {checkpoint.alertTitle}
                            </span>
                        )}
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Distance</small>
                        <strong>
                            {checkpoint.distance_from_origin_miles ?? "N/A"} miles
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>ETA</small>
                        <strong>
                            {Number(checkpoint.eta_hours || 0).toFixed(2)} hrs
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Temperature</small>
                        <strong>
                            {weather.temperature_c ?? "N/A"} °C
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Wind</small>
                        <strong>
                            {weather.wind_speed_kmh ?? "N/A"} km/h
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Wind Gusts</small>
                        <strong>
                            {weather.wind_gusts_kmh ?? "N/A"} km/h
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Rainfall</small>
                        <strong>
                            {weather.rain_mm ?? "N/A"} mm
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Snowfall</small>
                        <strong>
                            {weather.snowfall_cm ?? "N/A"} cm
                        </strong>
                    </div>

                    <div style={styles.checkpointMetric}>
                        <small>Overall Risk</small>
                        <strong style={{ color: riskColor(risk) }}>
                            {risk}
                        </strong>
                    </div>

                    <button
                        style={styles.panelButton}
                        onClick={() => {
                            setBottomTab("routes");
                            setSelectedCheckpoint(null);
                            setAlertCheckpoint(null);
                        }}
                    >
                        Back to Route Comparison
                    </button>
                </div>
            );
        }

        return (
            <div style={styles.routePanel}>
                <div style={styles.panelHeader}>
                    <h3>Route Comparison</h3>
                    <span>
                        {routes.length} routes · {totalCheckpoints} checkpoints
                    </span>
                </div>

                <div style={styles.tableWrapper}>
                    <table style={styles.table}>
                        <thead>
                            <tr>
                                <th>Parameter</th>

                                {routes.map((route, index) => (
                                    <th key={index}>
                                        {route.name || `Route ${index + 1}`}

                                        {isRecommended(route) && (
                                            <span style={styles.recommendedBadge}>
                                                Recommended
                                            </span>
                                        )}
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        <tbody>
                            {[
                                {
                                    label: "Distance",
                                    getValue: route =>
                                        `${Number(route.distance_miles || 0).toFixed(2)} mi`
                                },
                                {
                                    label: "Duration",
                                    getValue: route =>
                                        `${Number(route.duration_hours || 0).toFixed(2)} hrs`
                                },
                                {
                                    label: "Severe Risk Miles",
                                    getValue: route =>
                                        `${Number(route.analysis?.severe_risk_miles || 0).toFixed(2)} mi`
                                },
                                {
                                    label: "High Risk Miles",
                                    getValue: route =>
                                        `${Number(route.analysis?.high_risk_miles || 0).toFixed(2)} mi`
                                },
                                {
                                    label: "No Travel Miles",
                                    getValue: route =>
                                        `${Number(route.analysis?.no_travel_miles || 0).toFixed(2)} mi`
                                },
                                {
                                    label: "Overall Risk",
                                    getValue: route =>
                                        route.analysis?.overall_risk || "N/A"
                                }
                            ].map(row => (
                                <tr key={row.label}>
                                    <td>{row.label}</td>

                                    {routes.map((route, index) => (
                                        <td
                                            key={index}
                                            style={
                                                row.label === "Overall Risk"
                                                    ? {
                                                        color: riskColor(
                                                            route.analysis?.overall_risk
                                                        ),
                                                        fontWeight: "bold"
                                                    }
                                                    : {}
                                            }
                                        >
                                            {row.getValue(route)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {recommendedRoute && (
                    <div style={styles.recommendation}>
                        <strong>Recommended Route:</strong>{" "}
                        {recommendedRoute.name || recommendedRoute.route_id}
                    </div>
                )}
            </div>
        );
    };

    // MAIN CONTENT

    const renderContent = () => {
        switch (activeSection) {
            case "dashboard":
                return (
                    <div style={styles.dashboard}>
                        <div style={styles.welcomeHeader}>
                            <h1>Welcome to Spotter</h1>
                            <p>
                                Weather Intelligence for Safer Route Planning
                            </p>
                        </div>

                        <div style={styles.welcomeCard}>
                            <h2>Plan Your Next Journey</h2>
                            <p>
                                Analyse routes, monitor weather conditions,
                                and identify potential travel risks.
                            </p>

                            <button
                                style={styles.primaryButton}
                                onClick={() => setActiveSection("trip")}
                            >
                                Start New Trip →
                            </button>
                        </div>

                        <div style={styles.statusGrid}>
                            {[
                                ["Frontend", "React", "Running"],
                                ["Backend", "Django REST", "Integrated"],
                                ["Mapping", "Mapbox", "Integrated"],
                                ["Weather", "Open-Meteo", "Integrated"]
                            ].map(([title, value, status]) => (
                                <div key={title} style={styles.statusCard}>
                                    <h3>{title}</h3>
                                    <p>{value}</p>
                                    <span style={{ color: "#16a34a" }}>
                                        ● {status}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {tripDetails && (
                            <div style={styles.welcomeCard}>
                                <h3>Last Analysed Trip</h3>
                                <p>
                                    {tripDetails.origin} → {tripDetails.destination}
                                </p>

                                <button
                                    style={styles.primaryButton}
                                    onClick={() => setActiveSection("map")}
                                >
                                    View Previous Trip
                                </button>
                            </div>
                        )}
                    </div>
                );

            case "trip":
                return (
                    <TripPlanner
                        onRoutesGenerated={handleRoutesGenerated}
                    />
                );

            case "map":
                if (!routes.length) {
                    return (
                        <div style={styles.emptyState}>
                            <h2>No Route Available</h2>
                            <p>Generate a trip to display the map.</p>

                            <button
                                style={styles.primaryButton}
                                onClick={() => setActiveSection("trip")}
                            >
                                Plan a Trip
                            </button>
                        </div>
                    );
                }

                return (
                    <div style={styles.mapPage}>
                        <div style={styles.mapArea}>
                            <MapView
                                routes={routes}
                                origin={origin}
                                destination={destination}
                                recommendedRoute={recommendedRoute}
                                highlightedCheckpoint={alertCheckpoint}
                                onCheckpointSelect={handleCheckpointSelect}
                            />
                        </div>

                        <div style={styles.bottomPanel}>
                            <div style={styles.panelTabs}>
                                <button
                                    style={{
                                        ...styles.tabButton,
                                        ...(bottomTab === "routes"
                                            ? styles.activeTab
                                            : {})
                                    }}
                                    onClick={() => {
                                        setBottomTab("routes");
                                        setAlertCheckpoint(null);
                                    }}
                                >
                                    Route Comparison
                                </button>

                                {selectedCheckpoint && (
                                    <button
                                        style={{
                                            ...styles.tabButton,
                                            ...(bottomTab === "checkpoint"
                                                ? styles.activeTab
                                                : {})
                                        }}
                                        onClick={() => setBottomTab("checkpoint")}
                                    >
                                        Checkpoint Details
                                    </button>
                                )}
                            </div>

                            <div style={styles.panelContent}>
                                {renderBottomPanel()}
                            </div>
                        </div>
                    </div>
                );

            case "weather":
                return <WeatherRadar routes={routes} />;

            case "risk":
                return <RiskAnalysis routes={routes} />;

            case "alerts":
                return <Alerts routes={routes} />;

            default:
                return null;
        }
    };

    const isMap = activeSection === "map";

    return (
        <div style={styles.app}>

            <aside
                style={{
                    ...styles.sidebar,
                    width: sidebarOpen ? "240px" : "68px"
                }}
            >
                <div style={styles.sidebarHeader}>
                    <button
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                        style={styles.menuButton}
                    >
                        ☰
                    </button>

                    {sidebarOpen && (
                        <span style={styles.brand}>SPOTTER</span>
                    )}
                </div>

                <nav style={styles.navigation}>
                    {menuItems.map(item => (
                        <button
                            key={item.id}
                            onClick={() => setActiveSection(item.id)}
                            title={!sidebarOpen ? item.label : ""}
                            style={{
                                ...styles.navItem,
                                background:
                                    activeSection === item.id
                                        ? "#263b57"
                                        : "transparent",
                                color:
                                    activeSection === item.id
                                        ? "#ffffff"
                                        : "#bdc9d8"
                            }}
                        >
                            <span style={styles.navIcon}>{item.icon}</span>
                            {sidebarOpen && <span>{item.label}</span>}
                        </button>
                    ))}
                </nav>

                {sidebarOpen && (
                    <div style={styles.sidebarFooter}>
                        SPOTTER WEATHER INTELLIGENCE
                    </div>
                )}
            </aside>

            <main style={styles.workspace}>
                {!isMap && (
                    <header style={styles.topbar}>
                        <span style={styles.topbarTitle}>
                            {menuItems.find(
                                item => item.id === activeSection
                            )?.label}
                        </span>

                        <span style={styles.topbarBrand}>SPOTTER</span>
                    </header>
                )}

                <section
                    style={{
                        ...styles.content,
                        ...(isMap ? styles.mapContent : {})
                    }}
                >
                    {renderContent()}
                </section>
            </main>
        </div>
    );
}

const styles = {
    app: {
        display: "flex",
        width: "100%",
        height: "100vh",
        overflow: "hidden",
        background: "#f8fafc",
        fontFamily: "Arial, sans-serif",
        color: "#1e293b"
    },

    sidebar: {
        flexShrink: 0,
        height: "100vh",
        background: "#142235",
        color: "white",
        display: "flex",
        flexDirection: "column",
        transition: "width 0.25s ease",
        overflow: "hidden",
        zIndex: 20
    },

    sidebarHeader: {
        height: "65px",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        padding: "0 15px",
        gap: "15px",
        borderBottom: "1px solid #34445a"
    },

    menuButton: {
        border: "none",
        background: "transparent",
        color: "white",
        fontSize: "25px",
        cursor: "pointer"
    },

    brand: {
        fontSize: "19px",
        fontWeight: "bold",
        letterSpacing: "2px"
    },

    navigation: {
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        padding: "15px 8px"
    },

    navItem: {
        display: "flex",
        alignItems: "center",
        gap: "15px",
        minHeight: "48px",
        padding: "10px 12px",
        border: "none",
        borderRadius: "7px",
        cursor: "pointer",
        whiteSpace: "nowrap",
        textAlign: "left",
        fontSize: "14px"
    },

    navIcon: {
        width: "24px",
        minWidth: "24px",
        textAlign: "center",
        fontSize: "21px"
    },

    sidebarFooter: {
        marginTop: "auto",
        padding: "15px 10px",
        fontSize: "9px",
        color: "#94a3b8",
        textAlign: "center"
    },

    workspace: {
        flex: 1,
        minWidth: 0,
        height: "100vh",
        display: "flex",
        flexDirection: "column"
    },

    topbar: {
        height: "65px",
        flexShrink: 0,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "0 25px",
        background: "white",
        borderBottom: "1px solid #e2e8f0"
    },

    topbarTitle: {
        fontSize: "17px",
        fontWeight: "bold"
    },

    topbarBrand: {
        fontWeight: "bold",
        letterSpacing: "2px",
        color: "#2563eb"
    },

    content: {
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        overflow: "auto"
    },

    mapContent: {
        overflow: "hidden",
        display: "flex",
        flexDirection: "column"
    },

    dashboard: {
        width: "100%",
        boxSizing: "border-box",
        padding: "35px 4%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "25px"
    },

    welcomeHeader: {
        width: "100%",
        textAlign: "center"
    },

    welcomeCard: {
        width: "100%",
        maxWidth: "1000px",
        boxSizing: "border-box",
        padding: "35px",
        background: "white",
        borderRadius: "12px",
        border: "1px solid #e2e8f0",
        textAlign: "center"
    },

    primaryButton: {
        padding: "13px 22px",
        marginTop: "15px",
        background: "#2563eb",
        color: "white",
        border: "none",
        borderRadius: "7px",
        cursor: "pointer",
        fontWeight: "bold"
    },

    statusGrid: {
        width: "100%",
        maxWidth: "1000px",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
        gap: "15px"
    },

    statusCard: {
        padding: "22px",
        background: "white",
        border: "1px solid #e2e8f0",
        borderRadius: "12px",
        textAlign: "center"
    },

    mapPage: {
        width: "100%",
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden"
    },

    mapArea: {
        flex: 1,
        minHeight: 0,
        position: "relative",
        width: "100%"
    },

    bottomPanel: {
        height: "235px",
        flexShrink: 0,
        background: "white",
        borderTop: "1px solid #e2e8f0",
        boxShadow: "0 -3px 12px rgba(0,0,0,0.08)",
        display: "flex",
        flexDirection: "column",
        zIndex: 10
    },

    panelTabs: {
        display: "flex",
        gap: "10px",
        padding: "0 20px",
        borderBottom: "1px solid #e2e8f0",
        flexShrink: 0
    },

    tabButton: {
        padding: "13px 16px",
        background: "transparent",
        border: "none",
        borderBottom: "3px solid transparent",
        color: "#64748b",
        cursor: "pointer",
        fontWeight: "bold"
    },

    activeTab: {
        color: "#2563eb",
        borderBottom: "3px solid #2563eb"
    },

    panelContent: {
        flex: 1,
        minHeight: 0,
        overflow: "auto",
        padding: "12px 20px"
    },

    routePanel: {
        width: "100%"
    },

    panelHeader: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "10px"
    },

    tableWrapper: {
        width: "100%",
        overflowX: "auto"
    },

    table: {
        width: "100%",
        borderCollapse: "collapse",
        fontSize: "13px",
        textAlign: "left"
    },

    recommendedBadge: {
        display: "block",
        color: "#16a34a",
        fontSize: "10px",
        marginTop: "3px"
    },

    recommendation: {
        marginTop: "10px",
        color: "#16a34a",
        fontSize: "13px"
    },

    checkpointGrid: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "20px"
    },

    checkpointMetric: {
        display: "flex",
        flexDirection: "column",
        gap: "9px",
        minWidth: "100px"
    },

    panelButton: {
        padding: "9px 15px",
        border: "none",
        borderRadius: "6px",
        background: "#2563eb",
        color: "white",
        cursor: "pointer"
    },

    alertHighlight: {
        display: "inline-block",
        marginTop: "6px",
        padding: "5px 8px",
        borderRadius: "5px",
        background: "#fee2e2",
        color: "#b91c1c",
        fontSize: "11px",
        fontWeight: "bold"
    },

    emptyState: {
        padding: "60px",
        textAlign: "center"
    }
};

export default App;