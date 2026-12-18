import { useState, useEffect } from "react";
import API from "../services/api";

function getLocalDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getLocalTime() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");

    return `${hours}:${minutes}`;
}

function TripPlanner({ onRoutesGenerated }) {

    const [origin, setOrigin] = useState("");
    const [destination, setDestination] = useState("");

    const [selectedOrigin, setSelectedOrigin] = useState(null);
    const [selectedDestination, setSelectedDestination] = useState(null);

    const [originSuggestions, setOriginSuggestions] = useState([]);
    const [destinationSuggestions, setDestinationSuggestions] = useState([]);

    const [activeSearch, setActiveSearch] = useState(null);

    const [departureDate, setDepartureDate] = useState(getLocalDate());
    const [departureTime, setDepartureTime] = useState(getLocalTime());

    const [truckLoad, setTruckLoad] = useState("10");
    const [interval, setInterval] = useState(50);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // --------------------------------------------------
    // LOCATION AUTOCOMPLETE
    // --------------------------------------------------

    useEffect(() => {

        if (!activeSearch) return;

        const query = activeSearch === "origin"
            ? origin.trim()
            : destination.trim();

        if (query.length < 2) {

            if (activeSearch === "origin") {
                setOriginSuggestions([]);
            } else {
                setDestinationSuggestions([]);
            }

            return;
        }

        const timer = setTimeout(async () => {

            try {

                let proximity = "";

                // Bias destination search towards selected origin.
                if (
                    activeSearch === "destination" &&
                    selectedOrigin
                ) {
                    proximity =
                        `${selectedOrigin.longitude},${selectedOrigin.latitude}`;
                }

                const response = await API.get("geocode/", {
                    params: {
                        location: query,
                        ...(proximity ? { proximity } : {})
                    }
                });

                const suggestions =
                    response.data.suggestions || [];

                if (activeSearch === "origin") {
                    setOriginSuggestions(suggestions);
                } else {
                    setDestinationSuggestions(suggestions);
                }

            } catch (err) {

                console.error(
                    "Location search failed:",
                    err
                );

                if (activeSearch === "origin") {
                    setOriginSuggestions([]);
                } else {
                    setDestinationSuggestions([]);
                }
            }

        }, 350);

        return () => clearTimeout(timer);

    }, [origin, destination, activeSearch, selectedOrigin]);


    // --------------------------------------------------
    // SELECT LOCATION
    // --------------------------------------------------

    const chooseOrigin = (suggestion) => {

        setOrigin(suggestion.formatted_address);

        setSelectedOrigin(suggestion);

        setOriginSuggestions([]);

        setActiveSearch(null);

        setError("");
    };


    const chooseDestination = (suggestion) => {

        setDestination(suggestion.formatted_address);

        setSelectedDestination(suggestion);

        setDestinationSuggestions([]);

        setActiveSearch(null);

        setError("");
    };


    // --------------------------------------------------
    // GENERATE ROUTES
    // --------------------------------------------------

    const fetchRoutes = async (e) => {

        e.preventDefault();

        setError("");

        if (!origin.trim() || !destination.trim()) {

            setError(
                "Please enter both origin and destination."
            );

            return;
        }

        if (!selectedOrigin || !selectedDestination) {

            setError(
                "Please select both origin and destination from the location suggestions."
            );

            return;
        }

        if (
            selectedOrigin.longitude === selectedDestination.longitude &&
            selectedOrigin.latitude === selectedDestination.latitude
        ) {

            setError(
                "Origin and destination cannot be the same."
            );

            return;
        }

        if (!departureDate || !departureTime) {

            setError(
                "Please select departure date and time."
            );

            return;
        }

        const departure = new Date(
            `${departureDate}T${departureTime}`
        );

        if (Number.isNaN(departure.getTime())) {

            setError(
                "Please enter a valid departure date and time."
            );

            return;
        }

        if (departure < new Date()) {

            setError(
                "Departure date and time cannot be in the past."
            );

            return;
        }

        const load = Number(truckLoad);

        if (!Number.isFinite(load) || load <= 0) {

            setError(
                "Please enter a valid truck load greater than zero."
            );

            return;
        }

        setLoading(true);

        try {

            const response = await API.get("routes/", {

                params: {

                    origin: selectedOrigin.formatted_address,

                    destination: selectedDestination.formatted_address,

                    origin_longitude: selectedOrigin.longitude,

                    origin_latitude: selectedOrigin.latitude,

                    destination_longitude: selectedDestination.longitude,

                    destination_latitude: selectedDestination.latitude,

                    departure_date: departureDate,

                    departure_time: departureTime,

                    truck_load_tons: load,

                    interval_miles: interval
                }
            });

            const data = response.data;

            if (
                !Array.isArray(data.routes) ||
                data.routes.length === 0
            ) {

                throw new Error(
                    "No routes were returned. Please try different locations."
                );
            }

            if (data.routes.length > 3) {
                data.routes = data.routes.slice(0, 3);
            }

            const tripInformation = {

                origin_name: selectedOrigin.formatted_address,

                destination_name: selectedDestination.formatted_address,

                departure_date: departureDate,

                departure_time: departureTime,

                truck_load_tons: load,

                interval_miles: interval
            };

            if (typeof onRoutesGenerated === "function") {

                onRoutesGenerated({

                    ...data,

                    routes: data.routes,

                    tripDetails: {

                        ...tripInformation,

                        ...(data.trip_details || {})
                    }
                });

            } else {

                throw new Error(
                    "Route results could not be transferred to the map."
                );
            }

        } catch (err) {

            console.error(
                "Route generation error:",
                err
            );

            const serverError =
                err.response?.data?.error ||
                err.response?.data?.detail;

            setError(
                serverError ||
                err.message ||
                "Unable to generate routes. Please try again."
            );

        } finally {

            setLoading(false);
        }
    };


    // --------------------------------------------------
    // LOCATION FIELD
    // --------------------------------------------------

    const renderLocationField = (
        label,
        value,
        setValue,
        selected,
        setSelected,
        suggestions,
        chooseLocation,
        type
    ) => (

        <div style={styles.field}>

            <label style={styles.label}>
                {label}
            </label>

            <div style={styles.locationWrapper}>

                <input
                    type="text"
                    value={value}
                    onFocus={() => setActiveSearch(type)}
                    onChange={(e) => {

                        setValue(e.target.value);

                        setSelected(null);

                        setError("");

                        setActiveSearch(type);
                    }}
                    placeholder={
                        type === "origin"
                            ? "Enter starting location"
                            : "Enter destination"
                    }
                    style={styles.input}
                    required
                    autoComplete="off"
                />

                {activeSearch === type && suggestions.length > 0 && (

                    <div style={styles.suggestions}>

                        {suggestions.map((suggestion, index) => (

                            <button
                                type="button"
                                key={`${suggestion.longitude}-${suggestion.latitude}-${index}`}
                                style={styles.suggestionItem}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => chooseLocation(suggestion)}
                            >

                                <span style={styles.suggestionName}>
                                    {suggestion.name}
                                </span>

                                <span style={styles.suggestionAddress}>
                                    {suggestion.formatted_address}
                                </span>

                            </button>

                        ))}

                    </div>
                )}

            </div>

            {selected && (

                <div style={styles.selectedLocation}>
                    ✓ Location selected
                </div>
            )}

        </div>
    );


    // --------------------------------------------------
    // UI
    // --------------------------------------------------

    return (

        <div style={styles.container}>

            <div style={styles.heading}>

                <h1 style={styles.title}>
                    Plan Your Trip
                </h1>

                <p style={styles.subtitle}>
                    Generate alternative routes and analyse weather risks.
                </p>

            </div>


            <form
                onSubmit={fetchRoutes}
                style={styles.form}
            >

                <div style={styles.formGrid}>

                    {renderLocationField(
                        "Origin",
                        origin,
                        setOrigin,
                        selectedOrigin,
                        setSelectedOrigin,
                        originSuggestions,
                        chooseOrigin,
                        "origin"
                    )}

                    {renderLocationField(
                        "Destination",
                        destination,
                        setDestination,
                        selectedDestination,
                        setSelectedDestination,
                        destinationSuggestions,
                        chooseDestination,
                        "destination"
                    )}


                    <div style={styles.field}>

                        <label style={styles.label}>
                            Departure Date
                        </label>

                        <input
                            type="date"
                            value={departureDate}
                            min={getLocalDate()}
                            onChange={(e) => setDepartureDate(e.target.value)}
                            style={styles.input}
                            required
                        />

                    </div>


                    <div style={styles.field}>

                        <label style={styles.label}>
                            Departure Time
                        </label>

                        <input
                            type="time"
                            value={departureTime}
                            onChange={(e) => setDepartureTime(e.target.value)}
                            style={styles.input}
                            required
                        />

                    </div>


                    <div style={styles.field}>

                        <label style={styles.label}>
                            Truck Load (tons)
                        </label>

                        <input
                            type="number"
                            min="0.1"
                            step="0.1"
                            value={truckLoad}
                            onChange={(e) => setTruckLoad(e.target.value)}
                            placeholder="Enter truck load"
                            style={styles.input}
                            required
                        />

                    </div>


                    <div style={styles.field}>

                        <label style={styles.label}>
                            Checkpoint Interval
                        </label>

                        <select
                            value={interval}
                            onChange={(e) => setInterval(Number(e.target.value))}
                            style={styles.input}
                        >

                            <option value={10}>
                                Every 10 miles
                            </option>

                            <option value={25}>
                                Every 25 miles
                            </option>

                            <option value={50}>
                                Every 50 miles
                            </option>

                        </select>

                    </div>

                </div>


                <button
                    type="submit"
                    disabled={loading}
                    style={{
                        ...styles.submitButton,
                        background: loading ? "#94a3b8" : "#2563eb",
                        cursor: loading ? "not-allowed" : "pointer"
                    }}
                >

                    {loading
                        ? "Generating Routes..."
                        : "Generate Routes →"}

                </button>


                {error && (

                    <div style={styles.error}>
                        {error}
                    </div>

                )}

            </form>

        </div>
    );
}


// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = {

    container: {
        width: "100%",
        minHeight: "100%",
        boxSizing: "border-box",
        padding: "55px 30px",
        background: "#f8fafc",
        fontFamily: "Arial, sans-serif",
        color: "#1e293b"
    },

    heading: {
        textAlign: "center",
        marginBottom: "45px"
    },

    title: {
        fontSize: "36px",
        fontWeight: "700",
        margin: "0 0 8px"
    },

    subtitle: {
        fontSize: "17px",
        color: "#64748b",
        margin: 0
    },

    form: {
        width: "100%",
        maxWidth: "1020px",
        margin: "0 auto",
        padding: "35px",
        boxSizing: "border-box",
        background: "white",
        border: "1px solid #e2e8f0",
        borderRadius: "16px",
        boxShadow: "0 4px 15px rgba(0,0,0,0.06)"
    },

    formGrid: {
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: "30px 25px"
    },

    field: {
        display: "flex",
        flexDirection: "column",
        minWidth: 0
    },

    label: {
        fontSize: "16px",
        fontWeight: "600",
        marginBottom: "15px",
        textAlign: "center",
        color: "#334155"
    },

    locationWrapper: {
        position: "relative",
        width: "100%"
    },

    input: {
        width: "100%",
        height: "50px",
        padding: "0 14px",
        boxSizing: "border-box",
        border: "1px solid #cbd5e1",
        borderRadius: "9px",
        background: "white",
        color: "#1e293b",
        fontSize: "15px",
        outline: "none"
    },

    suggestions: {
        position: "absolute",
        top: "55px",
        left: 0,
        right: 0,
        zIndex: 1000,
        background: "white",
        border: "1px solid #cbd5e1",
        borderRadius: "9px",
        boxShadow: "0 8px 20px rgba(0,0,0,0.12)",
        maxHeight: "240px",
        overflowY: "auto"
    },

    suggestionItem: {
        display: "flex",
        flexDirection: "column",
        width: "100%",
        padding: "12px 14px",
        border: "none",
        borderBottom: "1px solid #e2e8f0",
        background: "white",
        textAlign: "left",
        cursor: "pointer",
        gap: "4px"
    },

    suggestionName: {
        fontSize: "14px",
        fontWeight: "700",
        color: "#1e293b"
    },

    suggestionAddress: {
        fontSize: "12px",
        color: "#64748b"
    },

    selectedLocation: {
        marginTop: "6px",
        fontSize: "12px",
        color: "#16a34a"
    },

    submitButton: {
        width: "100%",
        height: "52px",
        marginTop: "35px",
        border: "none",
        borderRadius: "9px",
        color: "white",
        fontSize: "16px",
        fontWeight: "700"
    },

    error: {
        marginTop: "18px",
        padding: "12px",
        color: "#dc2626",
        textAlign: "center",
        fontSize: "15px",
        lineHeight: "1.5"
    }
};

export default TripPlanner;