import requests

from datetime import datetime

from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from routing.services.geocoding import (
    get_coordinates,
    search_locations
)

from routing.services.routing_service import get_routes

from routing.services.checkpoint_generator import generate_checkpoints

from routing.services.weather_service import (
    get_weather_for_checkpoints
)

from routing.services.risk_calculator import calculate_weather_risk

from routing.services.route_analyzer import (
    analyze_route,
    recommend_route
)

from routing.services.radar_service import get_radar_forecast


# --------------------------------------------------
# HOME / HEALTH CHECK
# --------------------------------------------------

@api_view(["GET"])
def hello(request):

    return Response({
        "message": "Spotter Weather Intelligence API is running."
    })


# --------------------------------------------------
# WORLDWIDE LOCATION SEARCH
# --------------------------------------------------

@api_view(["GET"])
def geocode_location(request):

    location = request.query_params.get("location", "").strip()

    if not location:
        return Response(
            {"error": "Location is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    proximity = None

    proximity_value = request.query_params.get("proximity")

    if proximity_value:

        try:
            longitude, latitude = map(
                float,
                proximity_value.split(",")
            )

            if not -180 <= longitude <= 180:
                raise ValueError("Invalid proximity longitude.")

            if not -90 <= latitude <= 90:
                raise ValueError("Invalid proximity latitude.")

            proximity = (longitude, latitude)

        except (ValueError, TypeError):
            return Response(
                {"error": "Invalid proximity coordinates."},
                status=status.HTTP_400_BAD_REQUEST
            )

    try:

        suggestions = search_locations(
            location,
            proximity=proximity
        )

        return Response({
            "suggestions": suggestions
        })

    except ValueError as error:

        return Response(
            {"error": str(error)},
            status=status.HTTP_400_BAD_REQUEST
        )

    except requests.exceptions.RequestException as error:

        return Response(
            {"error": f"Geocoding service failed: {str(error)}"},
            status=status.HTTP_502_BAD_GATEWAY
        )

    except Exception as error:

        return Response(
            {"error": str(error)},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


# --------------------------------------------------
# RESOLVE SELECTED LOCATION
# --------------------------------------------------

def resolve_location(location_name, longitude, latitude):

    if longitude is not None and latitude is not None:

        longitude = float(longitude)
        latitude = float(latitude)

        if not -180 <= longitude <= 180:
            raise ValueError("Invalid longitude.")

        if not -90 <= latitude <= 90:
            raise ValueError("Invalid latitude.")

        return {
            "location": location_name,
            "longitude": longitude,
            "latitude": latitude
        }

    # Backward compatibility for requests without coordinates.
    return get_coordinates(location_name)


# --------------------------------------------------
# GENERATE ROUTES + WEATHER + RISK ANALYSIS
# --------------------------------------------------

@api_view(["GET"])
def generate_routes(request):

    origin_name = request.query_params.get("origin")

    destination_name = request.query_params.get("destination")

    departure_date = request.query_params.get("departure_date")

    departure_time = request.query_params.get("departure_time")

    truck_load_tons = request.query_params.get(
        "truck_load_tons", 10
    )

    interval_miles = request.query_params.get(
        "interval_miles", 50
    )

    if not origin_name or not destination_name:

        return Response(
            {"error": "Origin and destination are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not departure_date or not departure_time:

        return Response(
            {"error": "Departure date and time are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:

        truck_load_tons = float(truck_load_tons)

        interval_miles = int(interval_miles)

        if truck_load_tons <= 0:
            raise ValueError(
                "Truck load must be greater than zero."
            )

        if interval_miles not in [10, 25, 50]:
            raise ValueError(
                "Checkpoint interval must be 10, 25 or 50 miles."
            )

        departure_datetime = datetime.fromisoformat(
            f"{departure_date}T{departure_time}"
        )

        # ------------------------------------------
        # STEP 1: RESOLVE SELECTED LOCATIONS
        # ------------------------------------------

        origin = resolve_location(
            origin_name,
            request.query_params.get("origin_longitude"),
            request.query_params.get("origin_latitude")
        )

        destination = resolve_location(
            destination_name,
            request.query_params.get("destination_longitude"),
            request.query_params.get("destination_latitude")
        )

        # ------------------------------------------
        # STEP 2: GENERATE ALTERNATIVE ROUTES
        # ------------------------------------------

        routes = get_routes(origin, destination)

        if not routes:

            return Response(
                {"error": "No routes were found."},
                status=status.HTTP_404_NOT_FOUND
            )

        # ------------------------------------------
        # STEP 3: GENERATE CHECKPOINTS
        # ------------------------------------------

        all_checkpoints = []

        for route_index, route in enumerate(routes):

            checkpoints = generate_checkpoints(
                route,
                interval_miles=interval_miles
            )

            route["checkpoints"] = checkpoints

            for checkpoint_index, checkpoint in enumerate(checkpoints):

                latitude = checkpoint.get("latitude")

                longitude = checkpoint.get("longitude")

                if latitude is None or longitude is None:

                    raise ValueError(
                        f"Invalid coordinates at Route {route_index + 1}, "
                        f"Checkpoint {checkpoint_index + 1}."
                    )

                all_checkpoints.append({
                    "latitude": latitude,
                    "longitude": longitude,
                    "eta_hours": checkpoint.get("eta_hours", 0)
                })

        # ------------------------------------------
        # STEP 4: FETCH WEATHER IN ONE BATCH
        # ------------------------------------------

        weather_results = get_weather_for_checkpoints(
            checkpoints=all_checkpoints,
            departure_datetime=departure_datetime
        )

        if len(weather_results) != len(all_checkpoints):

            raise ValueError(
                "Weather results do not match generated checkpoints."
            )

        # ------------------------------------------
        # STEP 5: ASSIGN WEATHER AND CALCULATE RISK
        # ------------------------------------------

        weather_index = 0

        for route in routes:

            for checkpoint in route["checkpoints"]:

                weather = weather_results[weather_index]

                checkpoint["weather"] = weather

                checkpoint["risk"] = calculate_weather_risk(
                    weather,
                    truck_load_tons=truck_load_tons
                )

                weather_index += 1

        # ------------------------------------------
        # STEP 6: ROUTE RISK ANALYSIS
        # ------------------------------------------

        for route in routes:

            route["analysis"] = analyze_route(route)

        # ------------------------------------------
        # STEP 7: RECOMMEND BEST ROUTE
        # ------------------------------------------

        recommended_route = recommend_route(routes)

        # ------------------------------------------
        # STEP 8: RESPONSE
        # ------------------------------------------

        return Response({

            "origin": origin,

            "destination": destination,

            "trip_details": {
                "origin": origin_name,
                "destination": destination_name,
                "departure_date": departure_date,
                "departure_time": departure_time,
                "truck_load_tons": truck_load_tons,
                "checkpoint_interval_miles": interval_miles
            },

            "total_routes": len(routes),

            "recommended_route": recommended_route,

            "routes": routes

        })

    except ValueError as error:

        return Response(
            {"error": str(error)},
            status=status.HTTP_400_BAD_REQUEST
        )

    except requests.exceptions.RequestException as error:

        return Response(
            {"error": f"External API request failed: {str(error)}"},
            status=status.HTTP_502_BAD_GATEWAY
        )

    except Exception as error:

        return Response(
            {"error": f"Route generation failed: {str(error)}"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


# --------------------------------------------------
# WEATHER RADAR: 48-HOUR FORECAST
# --------------------------------------------------

@api_view(["POST"])
def weather_radar(request):

    checkpoints = request.data.get("checkpoints", [])

    if not isinstance(checkpoints, list) or not checkpoints:

        return Response(
            {"error": "Checkpoint locations are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if len(checkpoints) > 100:

        return Response(
            {"error": "Maximum 100 checkpoint locations allowed."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:

        validated_checkpoints = []

        for index, point in enumerate(checkpoints):

            latitude = float(point["latitude"])

            longitude = float(point["longitude"])

            if not -90 <= latitude <= 90:

                raise ValueError(
                    f"Invalid latitude at checkpoint {index + 1}."
                )

            if not -180 <= longitude <= 180:

                raise ValueError(
                    f"Invalid longitude at checkpoint {index + 1}."
                )

            validated_checkpoints.append({
                "checkpoint_id": point.get(
                    "checkpoint_id", index + 1
                ),
                "latitude": latitude,
                "longitude": longitude
            })

        forecast = get_radar_forecast(
            validated_checkpoints
        )

        return Response({

            "forecast_hours": 48,

            "total_locations": len(forecast),

            "locations": forecast

        })

    except (KeyError, TypeError, ValueError) as error:

        return Response(
            {"error": str(error)},
            status=status.HTTP_400_BAD_REQUEST
        )

    except requests.exceptions.RequestException as error:

        return Response(
            {"error": f"Weather API request failed: {str(error)}"},
            status=status.HTTP_502_BAD_GATEWAY
        )

    except Exception as error:

        return Response(
            {"error": f"Weather radar failed: {str(error)}"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )