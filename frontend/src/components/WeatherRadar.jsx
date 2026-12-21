import {
    useEffect,
    useMemo,
    useRef,
    useState
} from "react";

import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

import API from "../services/api";

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

const MAP_STYLES = {
    Streets: "mapbox://styles/mapbox/streets-v12",
    Satellite: "mapbox://styles/mapbox/satellite-streets-v12",
    Outdoors: "mapbox://styles/mapbox/outdoors-v12"
};

function WeatherRadar({ routes = [] }) {
    const mapContainer = useRef(null);
    const mapRef = useRef(null);

    const [forecastData, setForecastData] = useState([]);
    const [selectedHour, setSelectedHour] = useState(0);
    const [weatherType, setWeatherType] = useState("rain");
    const [mapStyle, setMapStyle] = useState("Streets");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // ----------------------------------------
    // COLLECT CHECKPOINTS
    // ----------------------------------------

    const checkpoints = useMemo(() => {
        const result = [];
        const seen = new Set();

        routes.forEach((route, routeIndex) => {
            (route.checkpoints || []).forEach((checkpoint, index) => {
                const latitude = Number(
                    checkpoint.latitude ?? checkpoint.lat
                );

                const longitude = Number(
                    checkpoint.longitude ?? checkpoint.lon
                );

                if (
                    !Number.isFinite(latitude) ||
                    !Number.isFinite(longitude)
                ) {
                    return;
                }

                const key =
                    `${latitude.toFixed(5)},${longitude.toFixed(5)}`;

                if (seen.has(key)) return;

                seen.add(key);

                result.push({
                    checkpoint_id:
                        checkpoint.checkpoint_id ?? index + 1,
                    latitude,
                    longitude,
                    route_name:
                        route.name || `Route ${routeIndex + 1}`
                });
            });
        });

        return result;
    }, [routes]);

    // ----------------------------------------
    // FETCH WEATHER FORECAST
    // ----------------------------------------

    useEffect(() => {
        if (!checkpoints.length) {
            setForecastData([]);
            setError("");
            return;
        }

        let cancelled = false;

        const fetchForecast = async () => {
            setLoading(true);
            setError("");

            try {
                const response = await API.post(
                    "weather-forecast/",
                    { checkpoints }
                );

                if (cancelled) return;

                const locations = response.data?.locations;

                if (!Array.isArray(locations) || !locations.length) {
                    throw new Error(
                        "No weather forecast locations were returned."
                    );
                }

                setForecastData(locations);
                setSelectedHour(0);

            } catch (err) {
                if (cancelled) return;

                console.error("Weather Radar Error:", err);

                setError(
                    err.response?.data?.error ||
                    err.response?.data?.detail ||
                    err.message ||
                    "Unable to load weather forecast."
                );

                setForecastData([]);

            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        fetchForecast();

        return () => {
            cancelled = true;
        };

    }, [checkpoints]);

    // ----------------------------------------
    // SELECTED FORECAST
    // ----------------------------------------

    const forecastTimes = forecastData[0]?.forecast || [];

    const selectedForecast = forecastTimes[selectedHour];

    // ----------------------------------------
    // WEATHER GEOJSON
    // ----------------------------------------

    const weatherGeoJSON = useMemo(() => {
        const features = [];

        forecastData.forEach(location => {
            const forecast = location.forecast?.[selectedHour];

            if (!forecast) return;

            let intensity = 0;

            if (weatherType === "rain") {
                intensity = Number(forecast.rain_mm || 0);
            }

            if (weatherType === "snow") {
                intensity = Number(forecast.snowfall_cm || 0);
            }

            if (weatherType === "wind") {
                intensity =
                    Number(forecast.wind_speed_kmh || 0) / 10;
            }

            features.push({
                type: "Feature",
                properties: {
                    intensity
                },
                geometry: {
                    type: "Point",
                    coordinates: [
                        location.longitude,
                        location.latitude
                    ]
                }
            });
        });

        return {
            type: "FeatureCollection",
            features
        };

    }, [forecastData, selectedHour, weatherType]);

    // ----------------------------------------
    // INITIALIZE MAP
    // ----------------------------------------

    useEffect(() => {
        if (mapRef.current || !mapContainer.current) return;

        if (!mapboxgl.accessToken) {
            setError("Mapbox access token is missing.");
            return;
        }

        const map = new mapboxgl.Map({
            container: mapContainer.current,
            style: MAP_STYLES.Streets,
            center: [-87.6298, 41.8781],
            zoom: 5
        });

        mapRef.current = map;

        map.addControl(
            new mapboxgl.NavigationControl(),
            "top-right"
        );

        map.on("load", () => {
            map.resize();
        });

        const observer = new ResizeObserver(() => {
            map.resize();
        });

        observer.observe(mapContainer.current);

        return () => {
            observer.disconnect();
            map.remove();
            mapRef.current = null;
        };

    }, []);

    // ----------------------------------------
    // DRAW ROUTES AND WEATHER HEATMAP
    // ----------------------------------------

    useEffect(() => {
        const map = mapRef.current;

        if (!map) return;

        const drawLayers = () => {
            if (!map.isStyleLoaded()) return;

            const oldLayers = [
                "weather-heatmap",
                "weather-points",
                "radar-routes"
            ];

            oldLayers.forEach(layer => {
                if (map.getLayer(layer)) {
                    map.removeLayer(layer);
                }
            });

            const oldSources = [
                "weather-source",
                "radar-routes-source"
            ];

            oldSources.forEach(source => {
                if (map.getSource(source)) {
                    map.removeSource(source);
                }
            });

            // ROUTE LINES

            const routeFeatures = routes
                .filter(route =>
                    route.geometry?.coordinates?.length
                )
                .map(route => ({
                    type: "Feature",
                    properties: {},
                    geometry: {
                        type: "LineString",
                        coordinates: route.geometry.coordinates
                    }
                }));

            map.addSource("radar-routes-source", {
                type: "geojson",
                data: {
                    type: "FeatureCollection",
                    features: routeFeatures
                }
            });

            map.addLayer({
                id: "radar-routes",
                type: "line",
                source: "radar-routes-source",
                paint: {
                    "line-color": "#2563eb",
                    "line-width": 4,
                    "line-opacity": 0.9
                }
            });

            // WEATHER SOURCE

            map.addSource("weather-source", {
                type: "geojson",
                data: weatherGeoJSON
            });

            map.addLayer({
                id: "weather-heatmap",
                type: "heatmap",
                source: "weather-source",
                paint: {
                    "heatmap-weight": [
                        "interpolate",
                        ["linear"],
                        ["get", "intensity"],
                        0, 0,
                        10, 1
                    ],

                    "heatmap-intensity": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        3, 0.8,
                        9, 2
                    ],

                    "heatmap-radius": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        3, 20,
                        9, 45
                    ],

                    "heatmap-opacity": 0.75,

                    "heatmap-color": [
                        "interpolate",
                        ["linear"],
                        ["heatmap-density"],
                        0, "rgba(0,0,255,0)",
                        0.2, "#2563eb",
                        0.4, "#22c55e",
                        0.6, "#eab308",
                        0.8, "#f97316",
                        1, "#dc2626"
                    ]
                }
            });

            map.addLayer({
                id: "weather-points",
                type: "circle",
                source: "weather-source",
                paint: {
                    "circle-radius": 6,
                    "circle-color": "#dc2626",
                    "circle-stroke-width": 2,
                    "circle-stroke-color": "#ffffff"
                }
            });

            // FIT ROUTES

            const bounds = new mapboxgl.LngLatBounds();
            let hasCoordinates = false;

            routeFeatures.forEach(feature => {
                feature.geometry.coordinates.forEach(coordinate => {
                    bounds.extend(coordinate);
                    hasCoordinates = true;
                });
            });

            if (hasCoordinates) {
                map.fitBounds(bounds, {
                    padding: 60,
                    duration: 800,
                    maxZoom: 10
                });
            }
        };

        const handleStyleLoad = () => {
            drawLayers();
        };

        map.on("style.load", handleStyleLoad);

        if (map.isStyleLoaded()) {
            drawLayers();
        }

        return () => {
            map.off("style.load", handleStyleLoad);
        };

    }, [routes, weatherGeoJSON, mapStyle]);

    // ----------------------------------------
    // CHANGE MAP STYLE
    // ----------------------------------------

    const changeMapStyle = (style) => {
        const map = mapRef.current;

        if (!map) return;

        setMapStyle(style);
        map.setStyle(MAP_STYLES[style]);
    };

    // ----------------------------------------
    // FORMAT TIME
    // ----------------------------------------

    const formatTime = (time) => {
        if (!time) return "Forecast unavailable";

        return new Date(time).toLocaleString([], {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit"
        });
    };

    // ----------------------------------------
    // WEATHER SUMMARY
    // ----------------------------------------

    const windMph = selectedForecast
        ? Number(selectedForecast.wind_speed_kmh || 0) * 0.621371
        : 0;

    const weatherSummary = [
        {
            label: "Temperature",
            value: selectedForecast
                ? `${selectedForecast.temperature_c ?? "--"} °C`
                : "--"
        },
        {
            label: "Wind Speed",
            value: selectedForecast
                ? `${windMph.toFixed(1)} mph`
                : "--"
        },
        {
            label: "Wind Direction",
            value: selectedForecast
                ? `${selectedForecast.wind_direction_degrees ?? "--"}°`
                : "--"
        },
        {
            label: "Rainfall",
            value: selectedForecast
                ? `${selectedForecast.rain_mm ?? 0} mm`
                : "--"
        },
        {
            label: "Snowfall",
            value: selectedForecast
                ? `${selectedForecast.snowfall_cm ?? 0} cm`
                : "--"
        },
        {
            label: "Precipitation",
            value: selectedForecast
                ? `${selectedForecast.precipitation_mm ?? 0} mm`
                : "--"
        }
    ];

    // ----------------------------------------
    // RENDER
    // ----------------------------------------

    return (
        <div style={styles.page}>

            {/* MAP AREA */}

            <div style={styles.mapSection}>

                <div
                    ref={mapContainer}
                    style={styles.map}
                />

                {/* MAP STYLE */}

                <select
                    value={mapStyle}
                    onChange={e => changeMapStyle(e.target.value)}
                    style={styles.mapSelect}
                >
                    {Object.keys(MAP_STYLES).map(style => (
                        <option key={style} value={style}>
                            {style}
                        </option>
                    ))}
                </select>

                {/* WEATHER LEGEND */}

                <div style={styles.mapLegend}>
                    <strong>
                        {weatherType.toUpperCase()} INTENSITY
                    </strong>

                    <span>Low</span>

                    <div style={styles.gradient} />

                    <span>High</span>
                </div>

                {loading && (
                    <div style={styles.loading}>
                        Loading weather forecast...
                    </div>
                )}

                {error && (
                    <div style={styles.error}>
                        <strong>Weather forecast unavailable</strong>
                        <p>{error}</p>
                    </div>
                )}

                {!routes.length && (
                    <div style={styles.empty}>
                        Generate a trip in Trip Planner to view its weather.
                    </div>
                )}

            </div>

            {/* BOTTOM PANEL - MATCHES MAP SECTION */}

            <section style={styles.bottomPanel}>

                {/* TAB BAR */}

                <div style={styles.panelTabs}>
                    <button style={styles.activeTab}>
                        Forecast Timeline
                    </button>
                </div>

                {/* PANEL CONTENT */}

                <div style={styles.panelContent}>

                    <div style={styles.panelHeader}>
                        <div>
                            <h3 style={styles.panelTitle}>
                                Forecast Timeline
                            </h3>

                            <p style={styles.forecastTime}>
                                {formatTime(selectedForecast?.time)}
                            </p>
                        </div>

                        <span style={styles.hourBadge}>
                            +{selectedHour} hours
                        </span>
                    </div>

                    {/* FORECAST SLIDER */}

                    <input
                        type="range"
                        min="0"
                        max={Math.max(0, forecastTimes.length - 1)}
                        value={selectedHour}
                        onChange={e =>
                            setSelectedHour(Number(e.target.value))
                        }
                        style={styles.slider}
                        disabled={!forecastTimes.length}
                    />

                    <div style={styles.timeLabels}>
                        <span>Now</span>
                        <span>+12 hours</span>
                        <span>+24 hours</span>
                        <span>+36 hours</span>
                        <span>+48 hours</span>
                    </div>

                    {/* WEATHER TYPE */}

                    <div style={styles.weatherTabs}>
                        {[
                            ["rain", "Rainfall"],
                            ["snow", "Snowfall"],
                            ["wind", "Wind"]
                        ].map(([type, label]) => (
                            <button
                                key={type}
                                onClick={() => setWeatherType(type)}
                                style={{
                                    ...styles.weatherTab,
                                    ...(weatherType === type
                                        ? styles.activeWeatherTab
                                        : {})
                                }}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    {/* WEATHER DETAILS */}

                    <div style={styles.summaryGrid}>
                        {weatherSummary.map(item => (
                            <div
                                key={item.label}
                                style={styles.summaryCard}
                            >
                                <span>{item.label}</span>
                                <strong>{item.value}</strong>
                            </div>
                        ))}
                    </div>

                    <div style={styles.footer}>
                        Forecast source: Open-Meteo |
                        Locations: {forecastData.length}
                    </div>

                </div>
            </section>

        </div>
    );
}

// ----------------------------------------
// STYLES
// ----------------------------------------

const styles = {
    page: {
        width: "100%",
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: "#f8fafc",
        boxSizing: "border-box"
    },

    mapSection: {
        flex: 1,
        minHeight: 0,
        width: "100%",
        position: "relative",
        overflow: "hidden"
    },

    map: {
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%"
    },

    mapSelect: {
        position: "absolute",
        top: "12px",
        right: "15px",
        zIndex: 5,
        padding: "9px",
        background: "white",
        border: "1px solid #cbd5e1",
        borderRadius: "7px"
    },

    mapLegend: {
        position: "absolute",
        bottom: "12px",
        left: "15px",
        zIndex: 5,
        display: "flex",
        alignItems: "center",
        gap: "9px",
        padding: "10px",
        background: "white",
        borderRadius: "8px",
        fontSize: "11px",
        boxShadow: "0 2px 8px rgba(0,0,0,0.12)"
    },

    gradient: {
        width: "90px",
        height: "10px",
        borderRadius: "5px",
        background:
            "linear-gradient(to right, #2563eb, #22c55e, #eab308, #f97316, #dc2626)"
    },

    loading: {
        position: "absolute",
        top: "12px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 6,
        background: "white",
        padding: "10px 18px",
        borderRadius: "7px",
        color: "#2563eb",
        boxShadow: "0 2px 8px rgba(0,0,0,0.12)"
    },

    error: {
        position: "absolute",
        top: "12px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 6,
        width: "min(600px, 85%)",
        padding: "12px",
        boxSizing: "border-box",
        background: "#fee2e2",
        color: "#b91c1c",
        borderRadius: "8px",
        textAlign: "center",
        fontSize: "13px"
    },

    empty: {
        position: "absolute",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        padding: "18px",
        background: "white",
        borderRadius: "9px",
        textAlign: "center"
    },

    // SAME HEIGHT AND STRUCTURE AS MAP BOTTOM PANEL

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

    activeTab: {
        padding: "13px 16px",
        background: "transparent",
        border: "none",
        borderBottom: "3px solid #2563eb",
        color: "#2563eb",
        cursor: "pointer",
        fontWeight: "bold"
    },

    panelContent: {
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        padding: "10px 20px"
    },

    panelHeader: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center"
    },

    panelTitle: {
        margin: "0",
        fontSize: "18px"
    },

    forecastTime: {
        margin: "3px 0",
        fontSize: "13px",
        color: "#64748b"
    },

    hourBadge: {
        padding: "7px 12px",
        background: "#dbeafe",
        color: "#1d4ed8",
        borderRadius: "7px",
        fontWeight: "bold"
    },

    slider: {
        width: "100%",
        marginTop: "5px",
        cursor: "pointer"
    },

    timeLabels: {
        display: "flex",
        justifyContent: "space-between",
        color: "#64748b",
        fontSize: "11px"
    },

    weatherTabs: {
        display: "flex",
        gap: "9px",
        marginTop: "8px"
    },

    weatherTab: {
        padding: "6px 14px",
        border: "1px solid #cbd5e1",
        borderRadius: "7px",
        background: "white",
        cursor: "pointer"
    },

    activeWeatherTab: {
        background: "#2563eb",
        color: "white",
        borderColor: "#2563eb"
    },

    summaryGrid: {
        display: "grid",
        gridTemplateColumns: "repeat(6, minmax(100px, 1fr))",
        gap: "10px",
        marginTop: "9px"
    },

    summaryCard: {
        display: "flex",
        flexDirection: "column",
        gap: "5px",
        padding: "9px",
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: "8px",
        fontSize: "12px"
    },

    footer: {
        marginTop: "7px",
        color: "#64748b",
        fontSize: "11px"
    }
};

export default WeatherRadar;
