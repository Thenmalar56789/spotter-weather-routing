import os
import requests
import hashlib
import json

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from django.core.cache import cache


VISUAL_CROSSING_URL = (
    "https://weather.visualcrossing.com/"
    "VisualCrossingWebServices/rest/services/timelinemulti"
)

REQUEST_TIMEOUT = (5, 15)
CACHE_TIMEOUT = 1800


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
    """Fetch multiple-location weather with caching."""

    cache_key = "visual_weather_" + hashlib.md5(
        json.dumps(params, sort_keys=True).encode()
    ).hexdigest()

    cached_data = cache.get(cache_key)

    if cached_data is not None:
        return cached_data

    api_key = os.environ.get("VISUAL_CROSSING_API_KEY")

    if not api_key:
        raise ValueError(
            "VISUAL_CROSSING_API_KEY is missing."
        )

    request_params = {
        **params,
        "key": api_key,
        "unitGroup": "metric",
        "include": "hours",
        "contentType": "json"
    }

    try:
        response = requests.post(
            VISUAL_CROSSING_URL,
            data=request_params,
            timeout=REQUEST_TIMEOUT
        )

        response.raise_for_status()
        data = response.json()

    except requests.exceptions.RequestException as error:
        raise ValueError(
            f"Visual Crossing weather request failed: {error}"
        )

    except ValueError as error:
        if "VISUAL_CROSSING_API_KEY" in str(error):
            raise
        raise ValueError(
            f"Invalid weather API response: {error}"
        )

    cache.set(
        cache_key,
        data,
        CACHE_TIMEOUT
    )

    return data


def get_weather_for_checkpoints(
    checkpoints,
    departure_datetime=None
):
    """
    Fetch hourly weather for multiple checkpoints.

    Each checkpoint contains:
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

    locations = "|".join(
        f'{checkpoint["latitude"]},{checkpoint["longitude"]}'
        for checkpoint in checkpoints
    )

    start_date = (
    departure_datetime - timedelta(days=1)
).date()

    end_date = (
        departure_datetime + timedelta(days=3)
    ).date()

    params = {
        "locations": locations,
        "datestart": start_date.isoformat(),
        "dateend": end_date.isoformat()
    }

    data = fetch_weather(params)

    location_data = data.get("locations", [])

    if len(location_data) != len(checkpoints):
        raise ValueError(
            "Visual Crossing returned an unexpected number "
            "of checkpoint locations."
        )

    results = []

    for index, location_weather in enumerate(location_data):

        days = location_weather.get("days", [])

        hours = []

        for day in days:
            hours.extend(day.get("hours", []))

        if not hours:
            raise ValueError(
                f"No hourly weather data for checkpoint {index + 1}."
            )

        location_timezone = location_weather.get("timezone")

        if not location_timezone:
            raise ValueError(
                f"Timezone missing for checkpoint {index + 1}."
            )

        local_timezone = ZoneInfo(location_timezone)

        arrival_local = arrival_times[index].astimezone(
            local_timezone
        )

        forecast_records = []

        for hour in hours:

            timestamp = hour.get("datetimeEpoch")

            if timestamp is not None:
                forecast_time = datetime.fromtimestamp(
                    timestamp,
                    tz=timezone.utc
                )
            else:
                local_time = datetime.fromisoformat(
                    hour["datetime"]
                )

                forecast_time = local_time.replace(
                    tzinfo=local_timezone
                ).astimezone(timezone.utc)

            forecast_records.append(
                (forecast_time, hour)
            )

        nearest_time, nearest_hour = min(
            forecast_records,
            key=lambda record: abs(
                (
                    record[0] - arrival_times[index]
                ).total_seconds()
            )
        )

        difference = abs(
            (
                nearest_time - arrival_times[index]
            ).total_seconds()
        )

        if difference > 3600:
            raise ValueError(
                f"No suitable forecast for checkpoint {index + 1}."
            )

        precipitation = nearest_hour.get("precip") or 0

        precipitation_types = (
            nearest_hour.get("preciptype") or []
        )

        rain = (
            precipitation
            if "rain" in precipitation_types
            else 0
        )

        snowfall = nearest_hour.get("snow") or 0

        weather = {
            "forecast_time": nearest_time.isoformat(),
            "arrival_time": arrival_times[index].isoformat(),

            "temperature_c": nearest_hour.get("temp"),

            "precipitation_mm": precipitation,
            "rain_mm": rain,
            "snowfall_cm": snowfall,

            "rain_mm_per_hour": rain,
            "snowfall_cm_per_hour": snowfall,

            "wind_speed_kmh": nearest_hour.get("windspeed"),
            "wind_gusts_kmh": nearest_hour.get("windgust")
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