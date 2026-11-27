"""Made-up demo data. Never use real personal details here."""

USER_PROFILE = {
    "first_name": "Alex",
    "last_name": "Muster",
    "email": "alex.muster@example.com",
    "phone": "+49 151 00000000",
    "birthdate": "1995-04-12",
    "home_city": "Munich",
    "preferences": {
        "transmission": "automatic",
        "vehicle_size": "compact",
        "fuel": "electric preferred",
        "protection": "full coverage",
    },
    "past_rentals": [
        {"city": "Berlin", "car": "BMW 1 Series", "days": 3},
        {"city": "Lisbon", "car": "VW ID.3", "days": 5},
    ],
}

UPCOMING_TRIPS = [
    {
        "type": "flight",
        "from": "Munich (MUC)",
        "to": "Hamburg (HAM)",
        "arrival": "2026-12-04T09:40:00",
        "return_departure": "2026-12-07T18:15:00",
        "purpose": "business",
        "travellers": 1,
    },
    {
        "type": "hotel",
        "city": "Innsbruck",
        "check_in": "2026-12-26",
        "check_out": "2027-01-02",
        "purpose": "ski holiday",
        "travellers": 4,
        "luggage": "skis",
    },
]

WEATHER = {
    "hamburg": {"city": "Hamburg", "forecast": "rain", "temp_c": 4},
    "innsbruck": {"city": "Innsbruck", "forecast": "snow", "temp_c": -6},
    "munich": {"city": "Munich", "forecast": "cloudy", "temp_c": 2},
}
