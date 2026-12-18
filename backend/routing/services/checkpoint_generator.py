from math import radians, sin, cos, sqrt, atan2


def calculate_distance(point1, point2):

    lon1, lat1 = point1
    lon2, lat2 = point2

    earth_radius = 3958.8

    lat1 = radians(lat1)
    lat2 = radians(lat2)

    dlat = lat2 - lat1
    dlon = radians(lon2 - lon1)

    a = (
        sin(dlat / 2) ** 2
        + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    )

    c = 2 * atan2(sqrt(a), sqrt(1 - a))

    return earth_radius * c


def interpolate_point(point1, point2, fraction):

    longitude = point1[0] + (
        point2[0] - point1[0]
    ) * fraction

    latitude = point1[1] + (
        point2[1] - point1[1]
    ) * fraction

    return [longitude, latitude]


def generate_checkpoints(route, interval_miles=50):

    coordinates = route["geometry"]["coordinates"]

    if len(coordinates) < 2:
        raise ValueError("Route geometry is insufficient.")

    segments = []
    total_distance = 0

    for i in range(len(coordinates) - 1):

        distance = calculate_distance(
            coordinates[i],
            coordinates[i + 1]
        )

        segments.append(distance)
        total_distance += distance

    if total_distance <= 0:
        raise ValueError("Invalid route distance.")

    checkpoint_distances = list(
        range(0, int(total_distance), interval_miles)
    )

    if not checkpoint_distances or checkpoint_distances[0] != 0:
        checkpoint_distances.insert(0, 0)

    if checkpoint_distances[-1] != int(total_distance):
        checkpoint_distances.append(total_distance)

    checkpoints = []

    for index, target_distance in enumerate(checkpoint_distances):

        remaining = target_distance
        location = coordinates[-1]

        if target_distance == 0:
            location = coordinates[0]

        else:
            for i, segment_distance in enumerate(segments):

                if remaining <= segment_distance:

                    fraction = (
                        remaining / segment_distance
                        if segment_distance > 0 else 0
                    )

                    location = interpolate_point(
                        coordinates[i],
                        coordinates[i + 1],
                        fraction
                    )

                    break

                remaining -= segment_distance

        eta_hours = (
            target_distance / total_distance
        ) * route["duration_hours"]

        checkpoints.append({
            "checkpoint_id": index + 1,
            "distance_from_origin_miles": round(
                target_distance, 2
            ),
            "longitude": location[0],
            "latitude": location[1],
            "eta_hours": round(eta_hours, 2)
        })

    return checkpoints