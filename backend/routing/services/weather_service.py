import requests
import time
import hashlib
import json

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from django.core.cache import cache


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

SESSION = requests.Session()

SESSION.headers.update({
    "User-Agent": "Spotter-Weather-Intelligence/1.0"
})

# Keep requests comfortably within Render's worker timeout.
REQUEST_TIMEOUT = (3, 8)

CACHE_TIMEOUT = 1800

# At most two attempts for temporary network/server errors.
MAX_RETRIES = 1


def normalize_departure_datetime(departure_datetime):
    """Convert departure datetime into an aware datetime."""

    if departure_datetime is None:
        departure_datetime = datetime.now(
            ZoneInfo("Asia/Kolkata")
        )

    if departure_datetime.tzinfo is None:
        departure_datetime = departure_datetime.replace(
            tzinfo=ZoneInfo("Asia/Kolkata")
        )

    return departure_datetime


def fetch_weather(params):
    """Fetch weather with caching and short, controlled retries."""

    cache_key = "weather_" + hashlib.md5(
        json.dumps(params, sort_keys=True).encode()
    ).hexdigest()

    cached_data = cache.get(cache_key)

    if cached_data is not None:
        return cached_data

    for attempt in range(MAX_RETRIES + 1):

        try:
            response = SESSION.get(
                OPEN_METEO_URL,
                params=params,
                timeout=REQUEST_TIMEOUT
            )

            # Do not wait repeatedly when the provider rate-limits us.
            if response.status_code == 429:
                raise ValueError(
                    "Open-Meteo rate limit reached. "
                    "Please wait briefly and try again."
                )

            # Retry temporary server errors only.
            if response.status_code >= 500:

                if attempt < MAX_RETRIES:
                    time.sleep(1)
                    continue

                response.raise_for_status()

            response.raise_for_status()

            data = response.json()

            cache.set(
                cache_key,
                data,
                CACHE_TIMEOUT
            )

            return data

        except ValueError:
            raise

        except requests.exceptions.RequestException as error:

            if attempt < MAX_RETRIES:
                time.sleep(1)
                continue

            raise ValueError(
                f"Weather API request failed: {str(error)}"
            )

    raise ValueError(
        "Weather API request failed after retries."
    )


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

        # Three days are sufficient for the intended 0–48h
        # trip forecast and reduce response size substantially.
        "forecast_days": 3
    }

    data = fetch_weather(params)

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
    """Backward-compatible single-checkpoint function."""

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