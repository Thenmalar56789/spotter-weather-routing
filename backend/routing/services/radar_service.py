import requests

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

SESSION = requests.Session()


def get_radar_forecast(checkpoints):
    """
    Fetch a 48-hour hourly weather forecast for multiple
    route checkpoints using one Open-Meteo request.
    """

    if not checkpoints:
        return []

    latitudes = ",".join(
        str(point["latitude"])
        for point in checkpoints
    )

    longitudes = ",".join(
        str(point["longitude"])
        for point in checkpoints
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
            "wind_direction_10m,"
            "wind_gusts_10m"
        ),
        "forecast_days": 3,
        "timezone": "UTC"
    }

    try:
        response = SESSION.get(
            OPEN_METEO_URL,
            params=params,
            timeout=(8, 25)
        )

        response.raise_for_status()
        data = response.json()

    except requests.exceptions.RequestException as error:
        raise ValueError(
            f"Weather radar API failed: {str(error)}"
        )

    if isinstance(data, dict):
        locations = [data]
    elif isinstance(data, list):
        locations = data
    else:
        raise ValueError("Invalid weather forecast response.")

    if len(locations) != len(checkpoints):
        raise ValueError(
            "Weather forecast location count mismatch."
        )

    now = datetime.now(timezone.utc)
    end_time = now + timedelta(hours=48)

    results = []

    for index, location in enumerate(locations):

        hourly = location.get("hourly", {})
        times = hourly.get("time", [])

        if not times:
            continue

        forecast = []

        for hour_index, time_string in enumerate(times):

            forecast_time = datetime.fromisoformat(
                time_string
            ).replace(tzinfo=timezone.utc)

            if not now <= forecast_time <= end_time:
                continue

            def value(key):
                values = hourly.get(key, [])

                if hour_index < len(values):
                    return values[hour_index]

                return None

            forecast.append({
                "time": forecast_time.isoformat(),
                "temperature_c": value("temperature_2m"),
                "precipitation_mm": value("precipitation"),
                "rain_mm": value("rain"),
                "snowfall_cm": value("snowfall"),
                "wind_speed_kmh": value("wind_speed_10m"),
                "wind_direction_degrees": value("wind_direction_10m"),
                "wind_gusts_kmh": value("wind_gusts_10m")
            })

        results.append({
            "checkpoint_id": checkpoints[index].get(
                "checkpoint_id", index + 1
            ),
            "latitude": checkpoints[index]["latitude"],
            "longitude": checkpoints[index]["longitude"],
            "forecast": forecast
        })

    return results
