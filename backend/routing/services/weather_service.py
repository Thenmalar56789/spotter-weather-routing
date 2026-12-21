import requests
import hashlib
import json
import re

from datetime import datetime, timedelta, timezone
from django.core.cache import cache


BASE_URL = "https://api.weather.gov"

SESSION = requests.Session()
SESSION.headers.update({
    "User-Agent": "SpotterWeatherIntelligence/1.0 (weather-routing-app)",
    "Accept": "application/geo+json"
})

TIMEOUT = (5, 15)
CACHE_TIMEOUT = 1800


def fetch_json(url):
    key = "nws_" + hashlib.md5(url.encode()).hexdigest()

    cached = cache.get(key)
    if cached is not None:
        return cached

    response = SESSION.get(url, timeout=TIMEOUT)
    response.raise_for_status()

    data = response.json()
    cache.set(key, data, CACHE_TIMEOUT)

    return data


def validate_us_coordinates(latitude, longitude):
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError("Invalid weather coordinates.")

    # NWS API only covers the United States and its supported territories.
    if not (24 <= latitude <= 50 and -125 <= longitude <= -66):
        raise ValueError(
            "National Weather Service forecasts are currently "
            "supported only for the contiguous United States."
        )


def parse_duration(value):
    match = re.search(r"PT(?:(\d+)H)?(?:(\d+)M)?", value)

    if not match:
        return 1

    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)

    return max((hours * 60 + minutes) / 60, 1 / 60)


def get_grid_data(latitude, longitude):
    validate_us_coordinates(latitude, longitude)

    point = fetch_json(
        f"{BASE_URL}/points/{latitude:.4f},{longitude:.4f}"
    )

    properties = point.get("properties", {})
    grid_url = properties.get("forecastGridData")
    hourly_url = properties.get("forecastHourly")

    if not grid_url or not hourly_url:
        raise ValueError("NWS forecast data unavailable for this location.")

    grid = fetch_json(grid_url)
    hourly = fetch_json(hourly_url)

    return grid.get("properties", {}), hourly.get(
        "properties", {}
    )


def parse_valid_time(valid_time):
    start, duration = valid_time.split("/", 1)

    start_time = datetime.fromisoformat(
        start.replace("Z", "+00:00")
    )

    return start_time, parse_duration(duration)


def get_layer_value(grid, layer_name, target_time):
    layer = grid.get(layer_name, {})
    values = layer.get("values", [])

    for item in values:
        start, duration = parse_valid_time(item["validTime"])
        end = start + timedelta(hours=duration)

        if start <= target_time < end:
            value = item.get("value")

            if value is None:
                return None

            return float(value), duration

    return None


def get_hourly_value(hourly, field, target_time):
    periods = hourly.get(field, {}).get("values", [])

    for item in periods:
        start, duration = parse_valid_time(item["validTime"])
        end = start + timedelta(hours=duration)

        if start <= target_time < end:
            return item.get("value")

    return None


def get_weather(latitude, longitude, arrival_time):
    grid, hourly = get_grid_data(latitude, longitude)

    wind = get_hourly_value(
        hourly, "windSpeed", arrival_time
    )

    gust = get_hourly_value(
        hourly, "windGust", arrival_time
    )

    temperature = get_hourly_value(
        hourly, "temperature", arrival_time
    )

    rain = get_layer_value(
        grid, "quantitativePrecipitation", arrival_time
    )

    snow = get_layer_value(
        grid, "snowfallAmount", arrival_time
    )

    def precipitation_rate(result):
        if result is None:
            return None

        amount, duration = result

        # NWS quantitative precipitation and snowfall use mm.
        return amount / duration

    def convert_temperature(value):
        if value is None:
            return None

        # NWS temperature uses Celsius.
        return float(value)

    def convert_wind(value):
        if not value:
            return None

        # NWS wind speed is commonly expressed as a range,
        # for example "5 to 10 mph".
        numbers = re.findall(r"\d+(?:\.\d+)?", value)

        if not numbers:
            return None

        return max(float(number) for number in numbers) * 1.609344

    rain_rate = precipitation_rate(rain)
    snow_rate = precipitation_rate(snow)

    return {
        "forecast_time": arrival_time.isoformat(),
        "arrival_time": arrival_time.isoformat(),

        "temperature_c": convert_temperature(temperature),

        "precipitation_mm": rain_rate,
        "rain_mm": rain_rate,

        "snowfall_cm": (
            snow_rate / 10 if snow_rate is not None else None
        ),

        "rain_mm_per_hour": rain_rate,
        "snowfall_cm_per_hour": (
            snow_rate / 10 if snow_rate is not None else None
        ),

        "wind_speed_kmh": convert_wind(wind),
        "wind_gusts_kmh": convert_wind(gust)
    }


def normalize_departure_datetime(departure_datetime):
    if departure_datetime is None:
        return datetime.now(timezone.utc)

    if departure_datetime.tzinfo is None:
        from zoneinfo import ZoneInfo
        departure_datetime = departure_datetime.replace(
            tzinfo=ZoneInfo("Asia/Kolkata")
        )

    return departure_datetime


def get_weather_for_checkpoints(
    checkpoints,
    departure_datetime=None
):
    if not checkpoints:
        return []

    departure_datetime = normalize_departure_datetime(
        departure_datetime
    )

    results = []

    for checkpoint in checkpoints:
        arrival = departure_datetime + timedelta(
            hours=float(checkpoint.get("eta_hours", 0))
        )

        arrival = arrival.astimezone(timezone.utc)

        weather = get_weather(
            float(checkpoint["latitude"]),
            float(checkpoint["longitude"]),
            arrival
        )

        results.append(weather)

    return results


def get_weather_for_checkpoint(
    latitude,
    longitude,
    eta_hours,
    departure_datetime=None
):
    checkpoint = {
        "latitude": latitude,
        "longitude": longitude,
        "eta_hours": eta_hours
    }

    return get_weather_for_checkpoints(
        [checkpoint],
        departure_datetime
    )[0]


def get_radar_forecast(checkpoints):
    if not checkpoints:
        return []

    now = datetime.now(timezone.utc)
    end_time = now + timedelta(hours=48)

    results = []

    for index, point in enumerate(checkpoints):
        latitude = float(point["latitude"])
        longitude = float(point["longitude"])

        grid, hourly = get_grid_data(latitude, longitude)

        forecast = []

        for period in hourly.get("periods", []):
            start = datetime.fromisoformat(
                period["startTime"].replace("Z", "+00:00")
            )

            if not now <= start <= end_time:
                continue

            rain = get_layer_value(
                grid, "quantitativePrecipitation", start
            )

            snow = get_layer_value(
                grid, "snowfallAmount", start
            )

            rain_rate = precipitation_rate(rain)
            snow_rate = precipitation_rate(snow)

            forecast.append({
                "time": start.isoformat(),
                "temperature_c": period.get("temperature"),

                "precipitation_mm": rain_rate,
                "rain_mm": rain_rate,

                "snowfall_cm": (
                    snow_rate / 10
                    if snow_rate is not None else None
                ),

                "wind_speed_kmh": convert_wind(
                    period.get("windSpeed")
                ),

                "wind_direction_degrees": None,

                "wind_gusts_kmh": convert_wind(
                    period.get("windGust")
                )
            })

        results.append({
            "checkpoint_id": point.get(
                "checkpoint_id", index + 1
            ),
            "latitude": latitude,
            "longitude": longitude,
            "forecast": forecast
        })

    return results


# Shared helper functions for radar forecasts.
def precipitation_rate(result):
    if result is None:
        return None

    amount, duration = result
    return amount / duration


def convert_wind(value):
    if not value:
        return None

    numbers = re.findall(r"\d+(?:\.\d+)?", value)

    if not numbers:
        return None

    return max(float(number) for number in numbers) * 1.609344