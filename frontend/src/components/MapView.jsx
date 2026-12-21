import {
    useEffect,
    useRef,
    useState,
    useCallback
} from "react";

import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

const ROUTE_COLORS = ["#2563eb", "#16a34a", "#9333ea"];

const MAP_STYLES = {
    Streets: "mapbox://styles/mapbox/streets-v12",
    Satellite: "mapbox://styles/mapbox/satellite-streets-v12",
    Outdoors: "mapbox://styles/mapbox/outdoors-v12",
    Light: "mapbox://styles/mapbox/light-v11"
};

const RISK_COLORS = {
    Low: "#16a34a",
    Moderate: "#eab308",
    High: "#ea580c",
    Severe: "#dc2626",
    "No Travel": "#7f1d1d"
};

function MapView({
    routes = [],
    origin,
    destination,
    recommendedRoute,
    highlightedCheckpoint,
    onCheckpointSelect
}) {
    const mapContainer = useRef(null);
    const mapRef = useRef(null);
    const markersRef = useRef([]);

    const [mapLoaded, setMapLoaded] = useState(false);
    const [visibleRoutes, setVisibleRoutes] = useState({});
    const [weatherOverlay, setWeatherOverlay] = useState(true);
    const [mapStyle, setMapStyle] = useState("Streets");

    const checkpointCallbackRef = useRef(onCheckpointSelect);

    useEffect(() => {
        checkpointCallbackRef.current = onCheckpointSelect;
    }, [onCheckpointSelect]);

    // INITIALIZE MAP
    useEffect(() => {
        if (mapRef.current || !mapContainer.current) return;

        if (!mapboxgl.accessToken) {
            console.error("Mapbox token is missing.");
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

        map.once("load", () => {
            map.resize();
            setMapLoaded(true);
        });

        const resizeObserver = new ResizeObserver(() => {
            map.resize();
        });

        resizeObserver.observe(mapContainer.current);

        return () => {
            resizeObserver.disconnect();

            markersRef.current.forEach(marker => marker.remove());
            markersRef.current = [];

            map.remove();
            mapRef.current = null;
        };
    }, []);

    // GET LOCATION COORDINATES
    const getCoordinates = useCallback((location) => {
        if (!location) return null;

        if (Array.isArray(location)) {
            return location;
        }

        if (
            location.longitude != null &&
            location.latitude != null
        ) {
            return [
                Number(location.longitude),
                Number(location.latitude)
            ];
        }

        if (
            location.lon != null &&
            location.lat != null
        ) {
            return [
                Number(location.lon),
                Number(location.lat)
            ];
        }

        if (location.coordinates) {
            return location.coordinates;
        }

        return null;
    }, []);

    // CHECK WHETHER THIS IS THE ALERT-SELECTED CHECKPOINT
    const isHighlighted = (routeIndex, checkpointIndex, checkpoint) => {
        if (!highlightedCheckpoint) return false;

        const selectedRoute = highlightedCheckpoint.routeIndex;
        const selectedCheckpoint = highlightedCheckpoint.checkpointIndex;

        if (
            selectedRoute !== undefined &&
            selectedCheckpoint !== undefined
        ) {
            return (
                selectedRoute === routeIndex &&
                selectedCheckpoint === checkpointIndex
            );
        }

        return (
            highlightedCheckpoint.checkpointId != null &&
            String(highlightedCheckpoint.checkpointId) ===
                String(checkpoint.checkpoint_id)
        );
    };

    // DRAW ROUTES AND CHECKPOINTS
    const drawMapElements = useCallback(() => {
        const map = mapRef.current;

        if (!map || !map.isStyleLoaded()) return;

        // REMOVE PREVIOUS ROUTE LAYERS AND SOURCES
        routes.forEach((route, index) => {
            const sourceId = `route-source-${index}`;
            const layerId = `route-layer-${index}`;

            if (map.getLayer(layerId)) {
                map.removeLayer(layerId);
            }

            if (map.getSource(sourceId)) {
                map.removeSource(sourceId);
            }
        });

        // REMOVE PREVIOUS MARKERS
        markersRef.current.forEach(marker => marker.remove());
        markersRef.current = [];

        const bounds = new mapboxgl.LngLatBounds();
        let hasCoordinates = false;

        let highlightedMarker = null;
        let highlightedCoordinates = null;

        // DRAW ROUTES
        routes.forEach((route, index) => {
            const coordinates = route.geometry?.coordinates;

            if (!coordinates?.length) return;

            const sourceId = `route-source-${index}`;
            const layerId = `route-layer-${index}`;

            const isRecommended =
                recommendedRoute &&
                (
                    route.id === recommendedRoute.id ||
                    route.route_id === recommendedRoute.route_id ||
                    route.name === recommendedRoute.name
                );

            map.addSource(sourceId, {
                type: "geojson",
                data: {
                    type: "Feature",
                    properties: {},
                    geometry: {
                        type: "LineString",
                        coordinates
                    }
                }
            });

            map.addLayer({
                id: layerId,
                type: "line",
                source: sourceId,

                layout: {
                    "line-join": "round",
                    "line-cap": "round",
                    visibility:
                        visibleRoutes[index] === false
                            ? "none"
                            : "visible"
                },

                paint: {
                    "line-color": isRecommended
                        ? "#9333ea"
                        : ROUTE_COLORS[index % ROUTE_COLORS.length],

                    "line-width": isRecommended ? 6 : 4,
                    "line-opacity": isRecommended ? 1 : 0.85
                }
            });

            coordinates.forEach(coordinate => {
                bounds.extend(coordinate);
                hasCoordinates = true;
            });

            // CHECKPOINT MARKERS
            (route.checkpoints || []).forEach(
                (checkpoint, checkpointIndex) => {
                    const longitude =
                        checkpoint.longitude ?? checkpoint.lon;

                    const latitude =
                        checkpoint.latitude ?? checkpoint.lat;

                    if (
                        longitude == null ||
                        latitude == null
                    ) return;

                    const riskValue =
                        typeof checkpoint.risk === "string"
                            ? checkpoint.risk
                            : checkpoint.risk?.risk_level || "Unknown";

                    const highlighted = isHighlighted(
                        index,
                        checkpointIndex,
                        checkpoint
                    );

                    const markerElement = document.createElement("div");

                    markerElement.style.width = highlighted ? "42px" : "30px";
                    markerElement.style.height = highlighted ? "42px" : "30px";
                    markerElement.style.borderRadius = "50%";

                    markerElement.style.background = highlighted
                        ? "#dc2626"
                        : RISK_COLORS[riskValue] || "#64748b";

                    markerElement.style.border = highlighted
                        ? "4px solid #ffffff"
                        : "2px solid white";

                    markerElement.style.boxShadow = highlighted
                        ? "0 0 0 5px rgba(220,38,38,0.35), 0 3px 12px rgba(0,0,0,0.4)"
                        : "0 2px 6px rgba(0,0,0,0.3)";

                    markerElement.style.display = "flex";
                    markerElement.style.alignItems = "center";
                    markerElement.style.justifyContent = "center";
                    markerElement.style.color = "white";
                    markerElement.style.fontWeight = "bold";
                    markerElement.style.fontSize = highlighted ? "15px" : "12px";
                    markerElement.style.cursor = "pointer";
                    markerElement.style.transition = "all 0.2s ease";

                    markerElement.textContent =
                        checkpoint.checkpoint_id ?? "";

                    const popup = new mapboxgl.Popup({
                        offset: highlighted ? 25 : 20
                    }).setText(
                        highlighted
                            ? `Selected Alert Checkpoint ${checkpoint.checkpoint_id} | ${riskValue} Risk`
                            : `Checkpoint ${checkpoint.checkpoint_id ?? ""} | ${riskValue} Risk`
                    );

                    const marker = new mapboxgl.Marker({
                        element: markerElement
                    })
                        .setLngLat([
                            Number(longitude),
                            Number(latitude)
                        ])
                        .setPopup(popup)
                        .addTo(map);

                    markerElement.addEventListener("click", () => {
                        checkpointCallbackRef.current?.({
                            ...checkpoint,
                            routeName: route.name || `Route ${index + 1}`
                        });
                    });

                    markerElement.style.display =
                        weatherOverlay &&
                        visibleRoutes[index] !== false
                            ? "flex"
                            : "none";

                    markersRef.current.push(marker);

                    if (highlighted) {
                        highlightedMarker = marker;
                        highlightedCoordinates = [
                            Number(longitude),
                            Number(latitude)
                        ];
                    }
                }
            );
        });

        // ORIGIN MARKER
        const originCoordinates = getCoordinates(origin);

        if (originCoordinates) {
            const marker = new mapboxgl.Marker({
                color: "#16a34a"
            })
                .setLngLat(originCoordinates)
                .setPopup(
                    new mapboxgl.Popup().setText("Origin")
                )
                .addTo(map);

            markersRef.current.push(marker);

            bounds.extend(originCoordinates);
            hasCoordinates = true;
        }

        // DESTINATION MARKER
        const destinationCoordinates = getCoordinates(destination);

        if (destinationCoordinates) {
            const marker = new mapboxgl.Marker({
                color: "#dc2626"
            })
                .setLngLat(destinationCoordinates)
                .setPopup(
                    new mapboxgl.Popup().setText("Destination")
                )
                .addTo(map);

            markersRef.current.push(marker);

            bounds.extend(destinationCoordinates);
            hasCoordinates = true;
        }

        // FOCUS ALERT CHECKPOINT
        if (highlightedCoordinates && highlightedMarker) {
            map.flyTo({
                center: highlightedCoordinates,
                zoom: 9,
                duration: 1200,
                essential: true
            });

            highlightedMarker.togglePopup();
        } else if (hasCoordinates) {
            // FIT MAP TO ROUTES
            map.fitBounds(bounds, {
                padding: 80,
                duration: 800,
                maxZoom: 12
            });
        }

    }, [
        routes,
        origin,
        destination,
        recommendedRoute,
        visibleRoutes,
        weatherOverlay,
        highlightedCheckpoint,
        getCoordinates
    ]);

    // DRAW WHEN MAP LOADS OR DATA CHANGES
    useEffect(() => {
        if (!mapLoaded) return;

        const map = mapRef.current;

        if (!map) return;

        if (map.isStyleLoaded()) {
            drawMapElements();
        }

        const handleStyleLoad = () => {
            drawMapElements();
        };

        map.on("style.load", handleStyleLoad);

        return () => {
            map.off("style.load", handleStyleLoad);
        };

    }, [mapLoaded, drawMapElements, mapStyle]);

    // TOGGLE ROUTE VISIBILITY
    const toggleRoute = (index) => {
        setVisibleRoutes(previous => ({
            ...previous,
            [index]: previous[index] === false
                ? true
                : false
        }));
    };

    // FIT VISIBLE ROUTES
    const fitAllRoutes = () => {
        const map = mapRef.current;

        if (!map) return;

        const bounds = new mapboxgl.LngLatBounds();
        let hasCoordinates = false;

        routes.forEach((route, index) => {
            if (visibleRoutes[index] === false) return;

            (route.geometry?.coordinates || []).forEach(coordinate => {
                bounds.extend(coordinate);
                hasCoordinates = true;
            });
        });

        if (hasCoordinates) {
            map.fitBounds(bounds, {
                padding: 80,
                duration: 1000,
                maxZoom: 12
            });
        }
    };

    // CHANGE MAP STYLE
    const changeMapStyle = (styleName) => {
        const map = mapRef.current;

        if (!map || !MAP_STYLES[styleName]) return;

        setMapStyle(styleName);

        map.setStyle(MAP_STYLES[styleName]);
    };

    return (
        <div style={styles.wrapper}>

            <div
                ref={mapContainer}
                style={styles.map}
            />

            {/* MAP TOOLBAR */}
            <div style={styles.toolbar}>

                <div style={styles.toolbarSection}>
                    <strong>Routes</strong>

                    {routes.map((route, index) => (
                        <button
                            key={route.id || index}
                            onClick={() => toggleRoute(index)}
                            style={{
                                ...styles.routeButton,
                                borderColor:
                                    ROUTE_COLORS[index % ROUTE_COLORS.length],
                                opacity:
                                    visibleRoutes[index] === false
                                        ? 0.5
                                        : 1
                            }}
                        >
                            <span
                                style={{
                                    ...styles.colorDot,
                                    background:
                                        ROUTE_COLORS[index % ROUTE_COLORS.length]
                                }}
                            />

                            {route.name || `Route ${index + 1}`}
                        </button>
                    ))}
                </div>

                <div style={styles.divider} />

                <button
                    onClick={() => setWeatherOverlay(value => !value)}
                    style={{
                        ...styles.toolbarButton,
                        background: weatherOverlay ? "#dbeafe" : "white"
                    }}
                >
                    Weather: {weatherOverlay ? "ON" : "OFF"}
                </button>

                <div style={styles.divider} />

                <select
                    value={mapStyle}
                    onChange={e => changeMapStyle(e.target.value)}
                    style={styles.styleSelect}
                >
                    {Object.keys(MAP_STYLES).map(name => (
                        <option key={name} value={name}>
                            {name}
                        </option>
                    ))}
                </select>

                <button
                    onClick={fitAllRoutes}
                    style={styles.toolbarButton}
                >
                    ⛶ Fit Routes
                </button>

            </div>

            {/* WEATHER RISK LEGEND */}
            {weatherOverlay && (
                <div style={styles.legend}>
                    <strong>Weather Risk</strong>

                    {Object.entries(RISK_COLORS).map(([label, color]) => (
                        <div key={label} style={styles.legendItem}>
                            <span
                                style={{
                                    ...styles.legendDot,
                                    background: color
                                }}
                            />
                            {label}
                        </div>
                    ))}
                </div>
            )}

            {/* ALERT CHECKPOINT LEGEND */}
            {highlightedCheckpoint && (
                <div style={styles.alertLegend}>
                    <span style={styles.alertLegendDot} />
                    Alert-selected checkpoint
                </div>
            )}

        </div>
    );
}

const styles = {
    wrapper: {
        width: "100%",
        height: "100%",
        minHeight: 0,
        position: "relative"
    },

    map: {
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%"
    },

    toolbar: {
        position: "absolute",
        top: "15px",
        left: "15px",
        zIndex: 5,
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "10px",
        padding: "10px 12px",
        background: "white",
        borderRadius: "10px",
        boxShadow: "0 2px 10px rgba(0,0,0,0.15)",
        maxWidth: "calc(100% - 90px)"
    },

    toolbarSection: {
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "7px",
        fontSize: "12px"
    },

    routeButton: {
        display: "flex",
        alignItems: "center",
        gap: "5px",
        padding: "7px 9px",
        border: "1px solid",
        borderRadius: "6px",
        background: "white",
        cursor: "pointer",
        fontSize: "12px"
    },

    colorDot: {
        width: "9px",
        height: "9px",
        borderRadius: "50%"
    },

    divider: {
        width: "1px",
        height: "25px",
        background: "#e2e8f0"
    },

    toolbarButton: {
        padding: "8px 11px",
        border: "1px solid #cbd5e1",
        borderRadius: "6px",
        background: "white",
        cursor: "pointer",
        fontSize: "12px",
        fontWeight: "600"
    },

    styleSelect: {
        padding: "8px",
        border: "1px solid #cbd5e1",
        borderRadius: "6px",
        background: "white",
        fontSize: "12px",
        cursor: "pointer"
    },

    legend: {
        position: "absolute",
        bottom: "15px",
        left: "15px",
        zIndex: 5,
        display: "flex",
        flexDirection: "column",
        gap: "7px",
        padding: "12px",
        background: "white",
        borderRadius: "9px",
        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        fontSize: "12px"
    },

    legendItem: {
        display: "flex",
        alignItems: "center",
        gap: "7px"
    },

    legendDot: {
        width: "10px",
        height: "10px",
        borderRadius: "50%"
    },

    alertLegend: {
        position: "absolute",
        bottom: "15px",
        right: "15px",
        zIndex: 5,
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "10px 13px",
        background: "white",
        borderRadius: "8px",
        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        fontSize: "12px",
        fontWeight: "600"
    },

    alertLegendDot: {
        width: "15px",
        height: "15px",
        borderRadius: "50%",
        background: "#dc2626",
        border: "3px solid white",
        boxShadow: "0 0 0 3px rgba(220,38,38,0.4)"
    }
};

export default MapView;