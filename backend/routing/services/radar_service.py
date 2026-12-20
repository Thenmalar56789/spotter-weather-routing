import os
import requests
import hashlib
import json

from datetime import datetime, timedelta, timezone
from django.core.cache import cache


VISUAL_CROSSING_URL = (
    "https://weather.visualcrossing.com/"
    "VisualCrossingWebServices/rest/services/timelinemulti"
)

REQUEST_TIMEOUT = (5, 15)
CACHE_TIMEOUT = 900


def get_radar_forecast(checkpoints):
    """
    Fetch a 48-hour hourly weather forecast for multiple
    route checkpoints using Visual Crossing.
    """

    if not checkpoints:
        return []

    api_key = os.environ.get("VISUAL_CROSSING_API_KEY")

    if not api_key:
        raise ValueError(
            "VISUAL_CROSSING_API_KEY is missing."
        )

    locations = "|".join(
        f'{point["latitude"]},{point["longitude"]}'
        for point in checkpoints
    )

    now = datetime.now(timezone.utc)
    end_time = now + timedelta(hours=48)

    params = {
        "locations": locations,
        "datestart": now.date().isoformat(),
        "dateend": (end_time.date() + timedelta(days=1)).isoformat(),
        "key": api_key,
        "unitGroup": "metric",
        "include": "hours",
        "contentType": "json"
    }

    cache_key = "radar_weather_" + hashlib.md5(
        json.dumps(
            {
                "locations": locations,
                "date": now.date().isoformat()
            },
            sort_keys=True
        ).encode()
    ).hexdigest()

    cached_data = cache.get(cache_key)

    if cached_data is not None:
        return cached_data

    try:
        response = requests.post(
            VISUAL_CROSSING_URL,
            data=params,
            timeout=REQUEST_TIMEOUT
        )

        response.raise_for_status()
        data = response.json()

    except requests.exceptions.RequestException as error:
        raise ValueError(
            f"Weather radar API failed: {str(error)}"
        )

    locations_data = data.get("locations", [])

    if len(locations_data) != len(checkpoints):
        raise ValueError(
            "Weather forecast location count mismatch."
        )

    results = []

    for index, location in enumerate(locations_data):

        days = location.get("days", [])
        hourly_records = []

        for day in days:
            hourly_records.extend(
                day.get("hours", [])
            )

        forecast = []

        for hour in hourly_records:

            timestamp = hour.get("datetimeEpoch")

            if timestamp is not None:
                forecast_time = datetime.fromtimestamp(
                    timestamp,
                    tz=timezone.utc
                )
            else:
                continue

            if not now <= forecast_time <= end_time:
                continue

            precipitation = hour.get("precip") or 0

            precipitation_types = (
                hour.get("preciptype") or []
            )

            rain = (
                precipitation
                if "rain" in precipitation_types
                else 0
            )

            snowfall = hour.get("snow") or 0

            forecast.append({
                "time": forecast_time.isoformat(),

                "temperature_c": hour.get("temp"),

                "precipitation_mm": precipitation,

                "rain_mm": rain,

                "snowfall_cm": snowfall,

                "wind_speed_kmh": hour.get("windspeed"),

                "wind_direction_degrees": hour.get(
                    "winddir"
                ),

                "wind_gusts_kmh": hour.get("windgust")
            })

        results.append({
            "checkpoint_id": checkpoints[index].get(
                "checkpoint_id", index + 1
            ),
            "latitude": checkpoints[index]["latitude"],
            "longitude": checkpoints[index]["longitude"],
            "forecast": forecast
        })

    cache.set(
        cache_key,
        results,
        CACHE_TIMEOUT
    )

    return results