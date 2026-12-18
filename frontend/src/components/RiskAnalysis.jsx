import { useMemo, useState } from "react";

function RiskAnalysis({ routes = [] }) {
    const [selectedRoute, setSelectedRoute] = useState(0);

    const route = routes[selectedRoute];

    const checkpoints = route?.checkpoints || [];
    const analysis = route?.analysis || {};

    const riskColors = {
        Low: "#16a34a",
        Moderate: "#eab308",
        High: "#f97316",
        Severe: "#dc2626",
        "No Travel": "#7f1d1d",
        Unknown: "#94a3b8"
    };

    const getRisk = (checkpoint) => {
        if (typeof checkpoint.risk === "string") {
            return checkpoint.risk;
        }

        return checkpoint.risk?.risk_level || "Unknown";
    };

    const getRiskCount = (risk) => {
        return checkpoints.filter(
            checkpoint => getRisk(checkpoint) === risk
        ).length;
    };

    const totalCheckpoints = checkpoints.length;

    const riskCategories = [
        {
            name: "Low",
            miles: analysis.low_risk_miles ?? 0
        },
        {
            name: "Moderate",
            miles: analysis.moderate_risk_miles ?? 0
        },
        {
            name: "High",
            miles: analysis.high_risk_miles ?? 0
        },
        {
            name: "Severe",
            miles: analysis.severe_risk_miles ?? 0
        },
        {
            name: "No Travel",
            miles: analysis.no_travel_miles ?? 0
        }
    ];

    const totalRiskMiles = riskCategories.reduce(
        (sum, item) => sum + Number(item.miles || 0),
        0
    );

    const severeMiles = Number(analysis.severe_risk_miles || 0);
    const highMiles = Number(analysis.high_risk_miles || 0);
    const noTravelMiles = Number(analysis.no_travel_miles || 0);

    const overallRisk =
        analysis.overall_risk || "Unknown";

    const riskScore =
        analysis.average_risk_score ??
        analysis.weighted_average_risk ??
        null;

    const selectedCheckpoints = useMemo(
        () => checkpoints,
        [checkpoints]
    );

    if (!routes.length) {
        return (
            <div style={styles.empty}>
                <h2>No Risk Analysis Available</h2>
                <p>Generate a trip in Trip Planner to analyse route risks.</p>
            </div>
        );
    }

    return (
        <div style={styles.page}>

            {/* HEADER */}

            <header style={styles.header}>
                <h1>Risk Analysis</h1>
                <p>
                    Analyse weather hazards and route safety conditions.
                </p>
            </header>

            {/* ROUTE SELECTOR */}

            <div style={styles.routeSelector}>
                <label>Select Route</label>

                <select
                    value={selectedRoute}
                    onChange={e =>
                        setSelectedRoute(Number(e.target.value))
                    }
                    style={styles.select}
                >
                    {routes.map((item, index) => (
                        <option key={item.id || index} value={index}>
                            {item.name || `Route ${index + 1}`}
                        </option>
                    ))}
                </select>
            </div>

            {/* SUMMARY CARDS */}

            <div style={styles.summaryGrid}>

                <div style={styles.card}>
                    <span>Overall Risk</span>
                    <strong
                        style={{
                            color: riskColors[overallRisk] || "#64748b"
                        }}
                    >
                        {overallRisk}
                    </strong>
                </div>

                <div style={styles.card}>
                    <span>Severe Risk Miles</span>
                    <strong style={{ color: "#dc2626" }}>
                        {severeMiles.toFixed(2)} mi
                    </strong>
                </div>

                <div style={styles.card}>
                    <span>High Risk Miles</span>
                    <strong style={{ color: "#f97316" }}>
                        {highMiles.toFixed(2)} mi
                    </strong>
                </div>

                <div style={styles.card}>
                    <span>No Travel Miles</span>
                    <strong style={{ color: "#7f1d1d" }}>
                        {noTravelMiles.toFixed(2)} mi
                    </strong>
                </div>

            </div>

            {/* RISK DISTRIBUTION */}

            <section style={styles.section}>
                <h2>Route Risk Distribution</h2>

                <div style={styles.distributionBar}>
                    {riskCategories.map(item => {
                        const percentage = totalRiskMiles > 0
                            ? (Number(item.miles) / totalRiskMiles) * 100
                            : 0;

                        if (!percentage) return null;

                        return (
                            <div
                                key={item.name}
                                title={`${item.name}: ${item.miles} miles`}
                                style={{
                                    width: `${percentage}%`,
                                    background: riskColors[item.name],
                                    height: "100%"
                                }}
                            />
                        );
                    })}
                </div>

                <div style={styles.legend}>
                    {riskCategories.map(item => (
                        <div key={item.name} style={styles.legendItem}>
                            <span
                                style={{
                                    ...styles.legendDot,
                                    background: riskColors[item.name]
                                }}
                            />

                            <span>
                                {item.name}:{" "}
                                {Number(item.miles).toFixed(2)} mi
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            {/* CHECKPOINT SUMMARY */}

            <section style={styles.section}>
                <h2>Checkpoint Risk Summary</h2>

                <div style={styles.summaryGrid}>
                    {Object.keys(riskColors)
                        .filter(name => name !== "Unknown")
                        .map(name => (
                            <div key={name} style={styles.card}>
                                <span>{name}</span>
                                <strong style={{ color: riskColors[name] }}>
                                    {getRiskCount(name)}
                                </strong>
                            </div>
                        ))}
                </div>

                <p style={styles.muted}>
                    Total checkpoints: {totalCheckpoints}
                </p>
            </section>

            {/* CHECKPOINT DETAILS */}

            <section style={styles.section}>
                <h2>Detailed Checkpoint Analysis</h2>

                <div style={styles.tableWrapper}>
                    <table style={styles.table}>
                        <thead>
                            <tr>
                                <th>Checkpoint</th>
                                <th>Distance</th>
                                <th>Wind</th>
                                <th>Rain</th>
                                <th>Snow</th>
                                <th>Wind Risk</th>
                                <th>Overall Risk</th>
                            </tr>
                        </thead>

                        <tbody>
                            {selectedCheckpoints.map((checkpoint, index) => {
                                const weather = checkpoint.weather || {};
                                const risk = checkpoint.risk || {};

                                const riskName = getRisk(checkpoint);

                                return (
                                    <tr key={index}>
                                        <td>
                                            {checkpoint.checkpoint_id ?? index + 1}
                                        </td>

                                        <td>
                                            {Number(
                                                checkpoint.distance_from_origin_miles || 0
                                            ).toFixed(1)} mi
                                        </td>

                                        <td>
                                            {weather.wind_speed_mph ??
                                                weather.wind_speed_kmh ??
                                                "N/A"}
                                            {weather.wind_speed_mph != null
                                                ? " mph"
                                                : weather.wind_speed_kmh != null
                                                    ? " km/h"
                                                    : ""}
                                        </td>

                                        <td>
                                            {weather.rain_inches ??
                                                weather.rain_mm ??
                                                "N/A"}
                                            {weather.rain_inches != null
                                                ? " in"
                                                : weather.rain_mm != null
                                                    ? " mm"
                                                    : ""}
                                        </td>

                                        <td>
                                            {weather.snowfall_inches ??
                                                weather.snowfall_cm ??
                                                "N/A"}
                                            {weather.snowfall_inches != null
                                                ? " in"
                                                : weather.snowfall_cm != null
                                                    ? " cm"
                                                    : ""}
                                        </td>

                                        <td>
                                            {risk.load_adjusted_wind_risk ||
                                                risk.wind_risk ||
                                                "N/A"}
                                        </td>

                                        <td>
                                            <span
                                                style={{
                                                    ...styles.riskBadge,
                                                    background:
                                                        riskColors[riskName] ||
                                                        "#94a3b8"
                                                }}
                                            >
                                                {riskName}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}

                            {!selectedCheckpoints.length && (
                                <tr>
                                    <td colSpan="7">
                                        No checkpoint data available.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* RECOMMENDATION */}

            <section style={styles.recommendation}>
                <h2>Route Safety Assessment</h2>

                <p>
                    Selected route:{" "}
                    <strong>
                        {route?.name || `Route ${selectedRoute + 1}`}
                    </strong>
                </p>

                <p>
                    Overall risk:{" "}
                    <strong
                        style={{
                            color: riskColors[overallRisk] || "#64748b"
                        }}
                    >
                        {overallRisk}
                    </strong>
                </p>

                {riskScore !== null && (
                    <p>
                        Average risk score: {Number(riskScore).toFixed(2)}
                    </p>
                )}

                {noTravelMiles > 0 ? (
                    <p style={{ color: "#7f1d1d", fontWeight: "bold" }}>
                        No Travel conditions detected along this route.
                        Review the affected checkpoints before travelling.
                    </p>
                ) : severeMiles > 0 ? (
                    <p style={{ color: "#dc2626", fontWeight: "bold" }}>
                        Severe weather conditions detected. Exercise caution
                        and review affected checkpoints.
                    </p>
                ) : highMiles > 0 ? (
                    <p style={{ color: "#ea580c", fontWeight: "bold" }}>
                        High-risk weather conditions detected. Monitor
                        weather conditions along the route.
                    </p>
                ) : (
                    <p style={{ color: "#16a34a", fontWeight: "bold" }}>
                        No Severe or No Travel segments reported in this
                        route analysis.
                    </p>
                )}
            </section>

        </div>
    );
}

const styles = {
    page: {
        height: "100%",
        overflowY: "auto",
        padding: "25px 30px",
        boxSizing: "border-box",
        background: "#f8fafc"
    },

    header: {
        textAlign: "center",
        marginBottom: "22px"
    },

    routeSelector: {
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: "12px",
        marginBottom: "20px"
    },

    select: {
        padding: "10px 15px",
        border: "1px solid #cbd5e1",
        borderRadius: "7px",
        background: "white"
    },

    summaryGrid: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        gap: "15px",
        marginBottom: "22px"
    },

    card: {
        padding: "18px",
        background: "white",
        border: "1px solid #e2e8f0",
        borderRadius: "10px",
        display: "flex",
        flexDirection: "column",
        gap: "10px"
    },

    section: {
        background: "white",
        padding: "22px",
        borderRadius: "10px",
        border: "1px solid #e2e8f0",
        marginBottom: "20px"
    },

    distributionBar: {
        height: "22px",
        width: "100%",
        display: "flex",
        overflow: "hidden",
        borderRadius: "7px",
        background: "#e2e8f0"
    },

    legend: {
        display: "flex",
        flexWrap: "wrap",
        gap: "18px",
        marginTop: "15px"
    },

    legendItem: {
        display: "flex",
        alignItems: "center",
        gap: "7px",
        fontSize: "13px"
    },

    legendDot: {
        width: "10px",
        height: "10px",
        borderRadius: "50%"
    },

    muted: {
        color: "#64748b",
        fontSize: "13px"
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

    riskBadge: {
        display: "inline-block",
        padding: "5px 9px",
        borderRadius: "5px",
        color: "white",
        fontSize: "11px",
        fontWeight: "bold"
    },

    recommendation: {
        background: "white",
        padding: "22px",
        border: "1px solid #e2e8f0",
        borderRadius: "10px",
        marginBottom: "20px"
    },

    empty: {
        textAlign: "center",
        padding: "70px 20px"
    }
};

export default RiskAnalysis;
