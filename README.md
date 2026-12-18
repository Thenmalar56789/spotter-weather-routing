# Spotter Weather Intelligence 🚛🌦️

A weather-aware truck route planning application that helps identify safer routes by analysing weather conditions along a journey.

Spotter integrates mapping, routing, weather forecasting, and risk assessment to compare available routes and recommend the safest option for transportation.

## 🚀 Features

### 1. Trip Planner
- Enter origin and destination.
- Select locations using location autocomplete.
- Specify departure date and time.
- Enter truck load weight.
- Select checkpoint intervals: 10, 25, or 50 miles.
- Generate available route alternatives.

### 2. Interactive Map
- Visualise routes on an interactive map.
- Display origin and destination markers.
- Show numbered weather checkpoints.
- Highlight the recommended route.
- Display checkpoint-specific risk indicators.
- Explore route details and comparisons.

### 3. Weather Intelligence
- Fetch weather forecasts using Open-Meteo.
- Analyse weather conditions at estimated checkpoint arrival times.
- Evaluate wind speed, wind gusts, rainfall, and snowfall.
- Display forecast information along the journey.

### 4. Weather Radar
- Visualise weather conditions along routes.
- Explore forecast data using a 0–48-hour slider.
- Switch between rain, snow, and wind overlays.
- Explore different map styles.

### 5. Risk Analysis
- Calculate weather-related risk at each checkpoint.
- Classify conditions into:
  - Low
  - Moderate
  - High
  - Severe
  - No Travel
- Apply additional truck-load-based wind risk rules.
- Display route-level risk distributions and charts.

### 6. Route Recommendation
Routes are evaluated using:
1. Lowest No Travel distance.
2. Lowest Severe-risk distance.
3. Lowest High-risk distance.
4. Lowest average risk score.
5. Shortest travel time.

The application recommends the route with the most favourable safety assessment.

### 7. Alerts
- Display weather-related route alerts.
- Highlight relevant checkpoints.
- Navigate directly from an alert to its location on the map.

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Backend | Python, Django |
| API | Django REST Framework |
| Mapping | Mapbox |
| Geocoding | Mapbox Search API |
| Routing | Mapbox Directions API |
| Weather Forecasting | Open-Meteo API |
| HTTP Requests | Axios, Python Requests |
| Styling | CSS |

## 🏗️ Architecture

```text
                 USER
                  |
                  v
           REACT FRONTEND
                  |
                  v
          DJANGO REST API
                  |
       +----------+----------+
       |          |          |
       v          v          v
   Geocoding   Routing    Weather API
   (Mapbox)    (Mapbox)  (Open-Meteo)
       |          |          |
       +----------+----------+
                  |
                  v
         CHECKPOINT GENERATOR
                  |
                  v
          WEATHER ANALYSIS
                  |
                  v
           RISK CALCULATOR
                  |
                  v
           ROUTE ANALYZER
                  |
                  v
        RECOMMENDATION ENGINE
                  |
                  v
          JSON RESPONSE
                  |
                  v
           REACT FRONTEND
                  |
                  v
       MAP AND ANALYTICS DISPLAY
```

## 📁 Project Structure

```text
spotter-weather-routing/
│
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── .gitignore
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites

- Python 3.10+
- Node.js and npm
- Git
- Mapbox access token

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd spotter-weather-routing
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate it:

**Windows:**

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables, including your Django secret key and Mapbox access token.

Run migrations:

```bash
python manage.py migrate
```

Start the Django development server:

```bash
python manage.py runserver
```

Backend default address:

```text
http://127.0.0.1:8000/
```

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Configure the frontend environment variables required by your application, including the backend API address and Mapbox access token.

Start the React development server:

```bash
npm run dev
```

Open the local address displayed in the terminal.

## 🔑 Environment Variables

Configure API keys and secrets through environment variables.

Examples:

```env
# Backend
SECRET_KEY=your_django_secret_key
DEBUG=True
MAPBOX_ACCESS_TOKEN=your_mapbox_token
```

```env
# Frontend
VITE_MAPBOX_ACCESS_TOKEN=your_mapbox_token
VITE_API_BASE_URL=http://127.0.0.1:8000/api/
```

Use the actual variable names expected by your project configuration.

**Security:** Never commit `.env` files, secret keys, or private API credentials to GitHub.

## 🌐 External APIs

- **Mapbox:** Geocoding, route generation, and interactive maps.
- **Open-Meteo:** Hourly weather forecasts for route checkpoints.

## 🎯 Project Objective

The objective of Spotter Weather Intelligence is to improve transportation route planning by combining geographical routing with time-aware weather forecasting and truck-load-based risk assessment.

Instead of selecting routes based only on distance or travel time, Spotter evaluates weather conditions throughout the journey to support safer transportation decisions.

---

**Spotter Weather Intelligence**  
Weather-aware routing for safer journeys. 🚛