import requests
from django.conf import settings


MAPBOX_GEOCODING_URL = (
    "https://api.mapbox.com/search/geocode/v6/forward"
)

REQUEST_TIMEOUT = 15


def search_locations(location, proximity=None):
    """
    Search worldwide for matching locations.
    Returns multiple selectable results.
    """

    token = settings.MAPBOX_ACCESS_TOKEN

    if not token:
        raise ValueError("Mapbox API token is missing.")

    if not location or not location.strip():
        return []

    params = {
        "q": location.strip(),
        "access_token": token,
        "limit": 5,
        "autocomplete": "true",
        "language": "en"
    }

    # Bias destination results towards the selected origin.
    # This does not restrict searches to a particular country.
    if proximity:
        params["proximity"] = (
            f"{proximity[0]},{proximity[1]}"
        )

    response = requests.get(
        MAPBOX_GEOCODING_URL,
        params=params,
        timeout=REQUEST_TIMEOUT
    )

    response.raise_for_status()

    data = response.json()

    suggestions = []

    for feature in data.get("features", []):

        coordinates = feature.get(
            "geometry", {}
        ).get("coordinates")

        if not coordinates or len(coordinates) < 2:
            continue

        longitude, latitude = coordinates

        properties = feature.get("properties", {})

        name = properties.get("name", location)

        formatted_address = properties.get(
            "full_address"
        )

        if not formatted_address:
            place_formatted = properties.get(
                "place_formatted", ""
            )

            formatted_address = (
                f"{name}, {place_formatted}"
                if place_formatted
                else name
            )

        suggestions.append({
            "name": name,
            "formatted_address": formatted_address,
            "longitude": longitude,
            "latitude": latitude
        })

    return suggestions


def get_coordinates(location):

    suggestions = search_locations(location)

    if not suggestions:
        raise ValueError(
            f"Location not found: {location}"
        )

    selected = suggestions[0]

    return {
        "location": selected["formatted_address"],
        "longitude": selected["longitude"],
        "latitude": selected["latitude"]
    }