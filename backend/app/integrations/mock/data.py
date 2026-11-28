"""SAMPLE DATA. Invented branches, vehicles and rates for development and demos.
None of this is live SIXT availability or pricing.
"""

from __future__ import annotations

# id -> (display name, kind, aliases, location fee EUR)
LOCATIONS: dict[str, dict] = {
    "munich-airport": {
        "name": "Munich Airport",
        "kind": "airport",
        "aliases": ["munich airport", "muc", "münchen flughafen", "flughafen münchen", "munich airport terminal 2"],
        "fee": 30.0,
        "city": "munich",
    },
    "munich-central-station": {
        "name": "Munich Central Station",
        "kind": "station",
        "aliases": [
            "munich central station",
            "munich hauptbahnhof",
            "munich hbf",
            "münchen hauptbahnhof",
            "münchner hauptbahnhof",
            "munich main station",
        ],
        "fee": 15.0,
        "city": "munich",
    },
    "berlin-airport": {
        "name": "Berlin Brandenburg Airport",
        "kind": "airport",
        "aliases": ["berlin airport", "ber", "berlin brandenburg airport"],
        "fee": 30.0,
        "city": "berlin",
    },
    "berlin-central-station": {
        "name": "Berlin Central Station",
        "kind": "station",
        "aliases": ["berlin central station", "berlin hauptbahnhof", "berlin hbf"],
        "fee": 15.0,
        "city": "berlin",
    },
    "hamburg-airport": {
        "name": "Hamburg Airport",
        "kind": "airport",
        "aliases": ["hamburg airport", "ham"],
        "fee": 30.0,
        "city": "hamburg",
    },
    "frankfurt-airport": {
        "name": "Frankfurt Airport",
        "kind": "airport",
        "aliases": ["frankfurt airport", "fra"],
        "fee": 30.0,
        "city": "frankfurt",
    },
}

CITY_ALIASES = {
    "munich": "munich",
    "münchen": "munich",
    "muenchen": "munich",
    "berlin": "berlin",
    "hamburg": "hamburg",
    "frankfurt": "frankfurt",
}

# Vehicle groups. features are "verified" equipment of the sample group.
VEHICLES: list[dict] = [
    {
        "id": "vw-polo",
        "name": "VW Polo",
        "category": "small",
        "seats": 5,
        "bags": 2,
        "transmission": "manual",
        "electric": False,
        "features": ["navigation"],
        "daily": 39.0,
    },
    {
        "id": "peugeot-e208",
        "name": "Peugeot e-208",
        "category": "small",
        "seats": 5,
        "bags": 2,
        "transmission": "automatic",
        "electric": True,
        "features": ["navigation"],
        "daily": 45.0,
    },
    {
        "id": "vw-golf",
        "name": "VW Golf",
        "category": "compact",
        "seats": 5,
        "bags": 3,
        "transmission": "automatic",
        "electric": False,
        "features": ["navigation"],
        "daily": 52.0,
    },
    {
        "id": "skoda-octavia-estate",
        "name": "Škoda Octavia Estate",
        "category": "estate",
        "seats": 5,
        "bags": 4,
        "transmission": "automatic",
        "electric": False,
        "features": ["navigation", "winter_tyres"],
        "daily": 64.0,
    },
    {
        "id": "vw-tiguan",
        "name": "VW Tiguan",
        "category": "suv",
        "seats": 5,
        "bags": 3,
        "transmission": "automatic",
        "electric": False,
        "features": ["all_wheel_drive", "winter_tyres", "navigation"],
        "daily": 79.0,
    },
    {
        "id": "vw-id4",
        "name": "VW ID.4",
        "category": "suv",
        "seats": 5,
        "bags": 3,
        "transmission": "automatic",
        "electric": True,
        "features": ["navigation", "heated_seats"],
        "daily": 84.0,
    },
    {
        "id": "bmw-x1",
        "name": "BMW X1 xDrive",
        "category": "premium",
        "seats": 5,
        "bags": 2,
        "transmission": "automatic",
        "electric": False,
        "features": ["all_wheel_drive", "winter_tyres", "heated_seats"],
        "daily": 89.0,
    },
    {
        "id": "bmw-5",
        "name": "BMW 5 Series",
        "category": "premium",
        "seats": 5,
        "bags": 3,
        "transmission": "automatic",
        "electric": False,
        "features": ["navigation", "heated_seats"],
        "daily": 119.0,
    },
    {
        "id": "vw-multivan",
        "name": "VW Multivan",
        "category": "van",
        "seats": 7,
        "bags": 5,
        "transmission": "automatic",
        "electric": False,
        "features": ["navigation"],
        "daily": 129.0,
    },
]

# Which groups each sample branch has. Central Station has no SUVs, so the "no match"
# path can be demonstrated.
AVAILABILITY: dict[str, list[str]] = {
    "munich-airport": [v["id"] for v in VEHICLES],
    "munich-central-station": ["vw-polo", "peugeot-e208", "vw-golf", "skoda-octavia-estate", "bmw-5"],
    "berlin-airport": [v["id"] for v in VEHICLES if v["id"] != "vw-multivan"],
    "berlin-central-station": ["vw-polo", "vw-golf", "skoda-octavia-estate", "vw-id4"],
    "hamburg-airport": [v["id"] for v in VEHICLES],
    "frankfurt-airport": [v["id"] for v in VEHICLES],
}

# Places where the sample weather treats Nov–Mar as snowy.
MOUNTAIN_PLACES = ["garmisch", "innsbruck", "zugspitze", "alps", "mountain", "berchtesgaden", "kitzbühel", "zermatt"]
