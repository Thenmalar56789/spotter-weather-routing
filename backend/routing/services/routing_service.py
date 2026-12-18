import os
import requests

MAPBOX_DIRECTIONS_URL = (
    "https://api.mapbox.com/directions/v5/mapbox/driving"
)


def get_routes(origin, destination):
    """
    Generate alternative driving routes using Mapbox Directions API.
    """

    token = os.environ.get("MAPBOX_ACCESS_TOKEN")

    if not token:
        raise ValueError(
            "MAPBOX_ACCESS_TOKEN is missing from backend environment."
        )

    origin_coordinates = (
        f'{origin["longitude"]},{origin["latitude"]}'
    )

    destination_coordinates = (
        f'{destination["longitude"]},{destination["latitude"]}'
    )

    coordinates = (
        f"{origin_coordinates};{destination_coordinates}"
    )

    params = {
        "access_token": token,
        "alternatives": "true",
        "geometries": "geojson",
        "overview": "full",
        "steps": "false",
        "continue_straight": "false"
    }

    response = requests.get(
        f"{MAPBOX_DIRECTIONS_URL}/{coordinates}",
        params=params,
        timeout=30
    )

    response.raise_for_status()

    data = response.json()

    if data.get("code") != "Ok":
        raise ValueError(
            data.get("message", "Mapbox could not generate routes.")
        )

    mapbox_routes = data.get("routes", [])

    if not mapbox_routes:
        raise ValueError("No driving routes were found.")

    routes = []

    for index, route in enumerate(mapbox_routes[:3]):

        routes.append({
            "id": f"route-{index + 1}",
            "route_id": f"Route {chr(65 + index)}",
            "name": f"Route {chr(65 + index)}",

            "distance_miles": round(
                route["distance"] / 1609.344,
                2
            ),

            "duration_hours": round(
                route["duration"] / 3600,
                2
            ),

            "geometry": route["geometry"]
        })

    return routes