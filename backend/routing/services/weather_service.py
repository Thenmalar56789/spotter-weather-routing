import requests

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

# Reuse one HTTP session instead of creating a session per checkpoint.
SESSION = requests.Session()

SESSION.headers.update({
    "User-Agent": "Spotter-Weather-Intelligence/1.0"
})

REQUEST_TIMEOUT = (8, 25)


def normalize_departure_datetime(departure_datetime):
    """
    Convert departure datetime into an aware datetime.
    Naive datetimes from the frontend are treated as India local time.
    """

    if departure_datetime is None:
        departure_datetime = datetime.now(
            ZoneInfo("Asia/Kolkata")
        )

    if departure_datetime.tzinfo is None:
        departure_datetime = departure_datetime.replace(
            tzinfo=ZoneInfo("Asia/Kolkata")
        )

    return departure_datetime


def get_weather_for_checkpoints(
    checkpoints,
    departure_datetime=None
):
    """
    Fetch weather for multiple checkpoints in one API request.

    Each checkpoint must contain:
        latitude
        longitude
        eta_hours
    """

    if not checkpoints:
        return []

    departure_datetime = normalize_departure_datetime(
        departure_datetime
    )

    arrival_times = []

    for checkpoint in checkpoints:
        arrival = departure_datetime + timedelta(
            hours=float(checkpoint.get("eta_hours", 0))
        )

        arrival_times.append(
            arrival.astimezone(timezone.utc)
        )

    # Open-Meteo supports multiple comma-separated locations.
    latitudes = ",".join(
        str(checkpoint["latitude"])
        for checkpoint in checkpoints
    )

    longitudes = ",".join(
        str(checkpoint["longitude"])
        for checkpoint in checkpoints
    )

    params = {
        "latitude": latitudes,
        "longitude": longitudes,

        "hourly": (
            "temperature_2m,"
            "precipitation,"
            "rain,"
            "snowfall,"
            "wind_speed_10m,"
            "wind_gusts_10m"
        ),

        "timezone": "UTC",
        "forecast_days": 16
    }

    try:
        response = SESSION.get(
            OPEN_METEO_URL,
            params=params,
            timeout=REQUEST_TIMEOUT
        )

        response.raise_for_status()

        data = response.json()

    except requests.exceptions.RequestException as error:
        raise ValueError(
            f"Weather API request failed: {str(error)}"
        )

    # Multiple locations return a list of forecast objects.
    if isinstance(data, dict):
        location_data = [data]
    elif isinstance(data, list):
        location_data = data
    else:
        raise ValueError(
            "Unexpected response received from Open-Meteo."
        )

    if len(location_data) != len(checkpoints):
        raise ValueError(
            "Weather API returned an unexpected number of locations."
        )

    results = []

    for index, location_weather in enumerate(location_data):

        hourly = location_weather.get("hourly", {})
        forecast_times = hourly.get("time", [])

        if not forecast_times:
            raise ValueError(
                f"No hourly weather data for checkpoint {index + 1}."
            )

        forecast_datetimes = [
            datetime.fromisoformat(value).replace(
                tzinfo=timezone.utc
            )
            for value in forecast_times
        ]

        arrival_time = arrival_times[index]

        nearest_index = min(
            range(len(forecast_datetimes)),
            key=lambda i: abs(
                (
                    forecast_datetimes[i] - arrival_time
                ).total_seconds()
            )
        )

        forecast_time = forecast_datetimes[nearest_index]

        difference = abs(
            (forecast_time - arrival_time).total_seconds()
        )

        if difference > 3600:
            raise ValueError(
                f"No suitable forecast for checkpoint {index + 1}."
            )

        def get_value(key):
            values = hourly.get(key, [])

            if nearest_index < len(values):
                return values[nearest_index]

            return None

        weather = {
            "forecast_time": forecast_time.isoformat(),
            "arrival_time": arrival_time.isoformat(),

            "temperature_c": get_value("temperature_2m"),

            "precipitation_mm": get_value("precipitation"),
            "rain_mm": get_value("rain"),
            "snowfall_cm": get_value("snowfall"),

            "rain_mm_per_hour": get_value("rain"),
            "snowfall_cm_per_hour": get_value("snowfall"),

            "wind_speed_kmh": get_value("wind_speed_10m"),
            "wind_gusts_kmh": get_value("wind_gusts_10m")
        }

        results.append(weather)

    return results


def get_weather_for_checkpoint(
    latitude,
    longitude,
    eta_hours,
    departure_datetime=None
):
    """
    Backward-compatible single-checkpoint function.
    """

    checkpoint = {
        "latitude": latitude,
        "longitude": longitude,
        "eta_hours": eta_hours
    }

    results = get_weather_for_checkpoints(
        [checkpoint],
        departure_datetime
    )

    return results[0]
