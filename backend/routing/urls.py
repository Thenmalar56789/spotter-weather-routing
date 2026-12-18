from django.urls import path
from routing import views

urlpatterns = [
    path("", views.hello, name="hello"),

    path(
        "geocode/",
        views.geocode_location,
        name="geocode"
    ),

    path(
        "routes/",
        views.generate_routes,
        name="generate_routes"
    ),

    path(
        "weather-forecast/",
        views.weather_radar,
        name="weather_radar"
    ),
]
