"""
Spotter Route Analyzer

Calculates route-level weather risk distribution and
selects the safest route using risk and travel time.
"""

RISK_WEIGHTS = {
    "Low": 1,
    "Moderate": 2,
    "High": 3,
    "Severe": 4,
    "No Travel": 5,
    "Unknown": 0
}


def get_checkpoint_risk(checkpoint):
    """
    Extract risk level from a checkpoint.
    Supports both dictionary and string risk formats.
    """

    risk = checkpoint.get("risk", "Unknown")

    if isinstance(risk, dict):
        return risk.get("risk_level", "Unknown")

    if isinstance(risk, str):
        return risk

    return "Unknown"


def analyze_route(route):
    """
    Calculate risk distribution in miles.

    Each checkpoint's forecast represents the road segment
    from that checkpoint to the next checkpoint.

    The final checkpoint represents the destination and
    does not create an additional road segment.
    """

    checkpoints = route.get("checkpoints", [])

    distance = float(route.get("distance_miles", 0) or 0)

    duration = float(route.get("duration_hours", 0) or 0)

    distribution = {
        "low_risk_miles": 0.0,
        "moderate_risk_miles": 0.0,
        "high_risk_miles": 0.0,
        "severe_risk_miles": 0.0,
        "no_travel_miles": 0.0,
        "unknown_risk_miles": 0.0
    }

    if not checkpoints or distance <= 0:
        return {
            **distribution,
            "overall_risk": "Unknown",
            "average_risk_score": 0,
            "distance_miles": round(distance, 2),
            "duration_hours": round(duration, 2),
            "total_checkpoints": len(checkpoints)
        }

    weighted_score = 0.0
    classified_miles = 0.0

    # Calculate each road segment using consecutive checkpoints.
    for index in range(len(checkpoints) - 1):

        current_checkpoint = checkpoints[index]
        next_checkpoint = checkpoints[index + 1]

        start_distance = float(
            current_checkpoint.get(
                "distance_from_origin_miles", 0
            )
        )

        end_distance = float(
            next_checkpoint.get(
                "distance_from_origin_miles", distance
            )
        )

        segment_miles = max(
            0.0,
            end_distance - start_distance
        )

        risk = get_checkpoint_risk(current_checkpoint)

        if risk == "Low":
            distribution["low_risk_miles"] += segment_miles

        elif risk == "Moderate":
            distribution["moderate_risk_miles"] += segment_miles

        elif risk == "High":
            distribution["high_risk_miles"] += segment_miles

        elif risk == "Severe":
            distribution["severe_risk_miles"] += segment_miles

        elif risk == "No Travel":
            distribution["no_travel_miles"] += segment_miles

        else:
            distribution["unknown_risk_miles"] += segment_miles

        risk_weight = RISK_WEIGHTS.get(risk, 0)

        if risk_weight > 0:
            weighted_score += segment_miles * risk_weight
            classified_miles += segment_miles

    # Handle small rounding differences in checkpoint distances.
    classified_total = sum(distribution.values())

    difference = distance - classified_total

    if difference > 0.01:
        distribution["unknown_risk_miles"] += difference

    # Average risk score
    average_risk_score = (
        weighted_score / classified_miles
        if classified_miles > 0
        else 0
    )

    # Overall route risk
    if distribution["no_travel_miles"] > 0:
        overall_risk = "No Travel"

    elif distribution["severe_risk_miles"] > 0:
        overall_risk = "Severe"

    elif distribution["high_risk_miles"] > 0:
        overall_risk = "High"

    elif distribution["moderate_risk_miles"] > 0:
        overall_risk = "Moderate"

    elif distribution["low_risk_miles"] > 0:
        overall_risk = "Low"

    else:
        overall_risk = "Unknown"

    # Round all distance values
    distribution = {
        key: round(value, 2)
        for key, value in distribution.items()
    }

    return {
        **distribution,
        "overall_risk": overall_risk,
        "average_risk_score": round(average_risk_score, 2),
        "distance_miles": round(distance, 2),
        "duration_hours": round(duration, 2),
        "total_checkpoints": len(checkpoints)
    }


def recommend_route(routes):
    """
    Recommend the safest route.

    Priority:
    1. Fewest No Travel miles.
    2. Fewest Severe-risk miles.
    3. Fewest High-risk miles.
    4. Lowest average risk score.
    5. Shortest travel time.
    """

    if not routes:
        return None

    analyzed_routes = []

    for route in routes:

        # Ensure every route has current analysis.
        route["analysis"] = analyze_route(route)

        analysis = route["analysis"]

        score = (
            analysis["no_travel_miles"],
            analysis["severe_risk_miles"],
            analysis["high_risk_miles"],
            analysis["average_risk_score"],
            analysis["duration_hours"]
        )

        analyzed_routes.append((score, route))

    # Lowest risk score wins.
    analyzed_routes.sort(key=lambda item: item[0])

    recommended = analyzed_routes[0][1]

    return recommended
