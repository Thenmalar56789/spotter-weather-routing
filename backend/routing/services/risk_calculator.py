
"""
Spotter Weather Risk Calculator

Implements the risk thresholds and truck-load rules
specified in the Spotter Full Stack Assessment.
"""

# Unit conversions
KMH_TO_MPH = 0.621371
MM_TO_INCHES = 0.0393701
CM_TO_INCHES = 0.393701
TONS_TO_POUNDS = 2000


RISK_LEVELS = {
    "Low": 1,
    "Moderate": 2,
    "High": 3,
    "Severe": 4,
    "No Travel": 5,
    "Unknown": 0
}


def classify_risk(value, thresholds):
    """
    Classify a weather measurement using assessment thresholds.
    """

    if value is None:
        return "Unknown"

    for upper_limit, risk in thresholds:
        if value < upper_limit:
            return risk

    return thresholds[-1][1]


def get_wind_risk(wind_mph):
    """Wind thresholds in miles per hour."""

    if wind_mph is None:
        return "Unknown"

    if wind_mph < 25:
        return "Low"
    elif wind_mph < 35:
        return "Moderate"
    elif wind_mph < 45:
        return "High"
    elif wind_mph < 55:
        return "Severe"
    else:
        return "No Travel"


def get_rain_risk(rain_inches_per_hour):
    """Rain thresholds in inches per hour."""

    if rain_inches_per_hour is None:
        return "Unknown"

    if rain_inches_per_hour < 0.10:
        return "Low"
    elif rain_inches_per_hour < 0.25:
        return "Moderate"
    elif rain_inches_per_hour < 0.50:
        return "High"
    elif rain_inches_per_hour <= 1.00:
        return "Severe"
    else:
        return "No Travel"


def get_snow_risk(snow_inches_per_hour):
    """Snow thresholds in inches per hour."""

    if snow_inches_per_hour is None:
        return "Unknown"

    if snow_inches_per_hour < 0.5:
        return "Low"
    elif snow_inches_per_hour < 1.0:
        return "Moderate"
    elif snow_inches_per_hour < 2.0:
        return "High"
    elif snow_inches_per_hour <= 3.0:
        return "Severe"
    else:
        return "No Travel"


def calculate_weather_risk(weather, truck_load_tons=10):
    """
    Calculate checkpoint weather risk and truck-load adjustment.

    Open-Meteo inputs:
        wind_speed_kmh
        wind_gusts_kmh
        rain_mm
        snowfall_cm

    Truck load:
        Short tons (1 ton = 2000 lb)
    """

    weather = weather or {}

    # Convert truck load to pounds
    load_pounds = float(truck_load_tons) * TONS_TO_POUNDS

    # Convert wind speed and gusts to mph
    wind_speed_kmh = weather.get("wind_speed_kmh")
    wind_gusts_kmh = weather.get("wind_gusts_kmh")

    wind_values = [
        float(value) * KMH_TO_MPH
        for value in [wind_speed_kmh, wind_gusts_kmh]
        if value is not None
    ]

    # Use the higher wind measurement for conservative assessment
    wind_mph = max(wind_values) if wind_values else None

    # Convert precipitation measurements
    rain_mm = weather.get("rain_mm")
    snowfall_cm = weather.get("snowfall_cm")

    rain_inches_per_hour = (
        float(rain_mm) * MM_TO_INCHES
        if rain_mm is not None else None
    )

    snow_inches_per_hour = (
        float(snowfall_cm) * CM_TO_INCHES
        if snowfall_cm is not None else None
    )

    # Individual weather risks
    wind_risk = get_wind_risk(wind_mph)

    rain_risk = get_rain_risk(rain_inches_per_hour)

    snow_risk = get_snow_risk(snow_inches_per_hour)

    # Load-adjusted wind risk
    load_adjusted_wind_risk = wind_risk

    if wind_mph is not None:

        # Rule 1: Wind >= 55 mph means No Travel for every load
        if wind_mph >= 55:
            load_adjusted_wind_risk = "No Travel"

        # Rule 2: Wind 45-54 mph + load > 30,000 lb
        elif 45 <= wind_mph < 55 and load_pounds > 30000:
            load_adjusted_wind_risk = "No Travel"

        # Rule 3: Wind 35-44 mph + load > 40,000 lb
        elif 35 <= wind_mph < 45 and load_pounds > 40000:
            load_adjusted_wind_risk = "Severe"

    # Overall checkpoint risk
    risks = [
        wind_risk,
        rain_risk,
        snow_risk,
        load_adjusted_wind_risk
    ]

    known_risks = [
        risk for risk in risks
        if risk != "Unknown"
    ]

    if not known_risks:
        overall_risk = "Unknown"
    else:
        overall_risk = max(
            known_risks,
            key=lambda risk: RISK_LEVELS[risk]
        )

    return {
        "wind_risk": wind_risk,
        "rain_risk": rain_risk,
        "snow_risk": snow_risk,
        "load_adjusted_wind_risk": load_adjusted_wind_risk,
        "risk_level": overall_risk,

        "measurements": {
            "wind_speed_mph": round(wind_mph, 2) if wind_mph is not None else None,
            "rain_inches_per_hour": round(rain_inches_per_hour, 4) if rain_inches_per_hour is not None else None,
            "snow_inches_per_hour": round(snow_inches_per_hour, 4) if snow_inches_per_hour is not None else None,
            "truck_load_pounds": round(load_pounds, 2)
        }
    }
