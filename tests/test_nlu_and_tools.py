import json

import pytest

from tripfoundry import nlu, vocab
from tripfoundry.tools import TOOLS, Toolbox, compact_plan


@pytest.mark.parametrize("text, expected", [
    ("bali", ("indonesia", "indonesia-bali-seminyak")),
    ("NYC", ("usa", "usa-new-york-city")),
    ("the uk", ("uk", "")),
    ("Kyoto", ("japan", "japan-kyoto")),
    ("ladakh", ("india", "india-leh")),
    ("new zealand", ("newzealand", "")),
    ("korea", ("southkorea", "")),
    ("atlantis", ("", "")),
])
def test_resolve_places(text, expected):
    assert vocab.resolve(text) == expected


def test_resolve_origin():
    assert vocab.resolve_origin("Mumbai") == "BOM"
    assert vocab.resolve_origin("bangalore") == "BLR"
    assert vocab.resolve_origin("del") == "DEL"
    assert vocab.resolve_origin("london") == ""


@pytest.mark.parametrize("text, intent, fields", [
    ("plan 7 days in japan for 2 people", "plan", {"country_id": "japan", "days": 7, "travellers": 2}),
    ("help me plan a trip to Japan", "plan", {"country_id": "japan"}),
    ("where should i go in december under 1 lakh", "recommend", {"month": 12, "budget_inr": 100000}),
    ("japan vs south korea", "compare", {"countries": ["japan", "southkorea"]}),
    ("packing list for ladakh in october", "packing", {"city_id": "india-leh", "month": 10}),
    ("best time to visit iceland", "weather", {"country_id": "iceland"}),
    ("Plan a 5 day honeymoon in Bali from Mumbai with a budget of 2.5 lakh", "plan",
     {"days": 5, "travellers": 2, "budget_inr": 250000, "origin": "BOM", "style": ""}),
    ("plan a budget trip to bali", "plan", {"style": "Budget"}),
    ("recommend hotels in paris", "hotels", {"city_id": "france-paris"}),
    ("cheap flights to dubai from bangalore", "flights", {"origin": "BLR", "city_id": "uae-dubai"}),
    ("a luxury week in italy for a family of 4", "plan", {"days": 7, "travellers": 4, "style": "Luxury"}),
    ("do I need a visa for vietnam", "visa", {"country_id": "vietnam"}),
    ("make it cheaper", "unknown", {"style_shift": -1}),
    ("hi", "greeting", {}),
    ("suggest beach destinations for a long weekend", "recommend", {"days": 4, "interests": ["beach"]}),
])
def test_parse(text, intent, fields):
    p = nlu.parse(text)
    assert p.intent == intent
    for key, value in fields.items():
        assert getattr(p, key) == value, key


def test_currency_parse():
    p = nlu.parse("how much is ₹50,000 in thailand?")
    assert (p.intent, p.amount, p.amount_currency, p.target_currency) == ("currency", 50000, "INR", "THB")
    p = nlu.parse("convert 100 usd to inr")
    assert (p.amount, p.amount_currency, p.target_currency) == (100, "USD", "INR")


def test_unknown_place():
    assert nlu.unknown_place("plan a trip to atlantis") == "Atlantis"
    assert nlu.unknown_place("whats the visa for narnia", include_for=True) == "Narnia"
    assert nlu.unknown_place("plan 5 days in december") == ""


# --------------------------------------------------------------------------- tools


def test_every_tool_schema_matches_its_function():
    import inspect
    for name, (fn, desc, schema) in TOOLS.items():
        params = set(inspect.signature(fn).parameters)
        assert set(schema["properties"]) == params, name
        assert set(schema.get("required", [])) <= params
        assert desc


def test_toolbox_records_trace_and_plan():
    steps = []
    box = Toolbox(defaults={"origin": "BOM", "travellers": 3}, on_call=steps.append)
    plan = box.call("plan_trip", {"destination": "Japan", "days": 5})
    assert plan["travellers"] == 3 and plan["flight"]["origin_iata"] == "BOM"
    assert box.plan is plan
    assert steps[0]["tool"] == "plan_trip" and steps[0]["ok"]


def test_toolbox_errors_are_returned_not_raised():
    box = Toolbox()
    assert "Unknown destination" in box.call("plan_trip", {"destination": "Atlantis"})["error"]
    assert "Unknown tool" in box.call("teleport", {})["error"]
    assert "past" in box.call("plan_trip", {"destination": "Japan", "start_date": "2001-01-01"})["error"]
    assert "YYYY-MM-DD" in box.call("plan_trip", {"destination": "Japan", "start_date": "next tuesday"})["error"]
    # Unknown arguments from the model are dropped rather than crashing.
    assert "error" not in box.call("search_flights", {"destination": "Japan", "wings": 2})
    assert box.plan is None
    assert [s["ok"] for s in box.trace] == [False, False, False, False, True]


def test_budget_auto_style():
    box = Toolbox()
    plan = box.call("plan_trip", {"destination": "Japan", "days": 7, "budget_inr": 600000, "style": "auto"})
    assert plan["within_budget"] is True
    assert plan["style"] == "Budget"


def test_model_view_is_compact_json():
    box = Toolbox()
    view = box.call_for_model("plan_trip", {"destination": "Bali", "days": 4})
    json.dumps(view)
    assert view["route"].startswith("Bali")
    assert len(view["days_outline"]) == 4
    assert len(json.dumps(view)) < 6000
    assert compact_plan(box.plan)["total_inr"] == box.plan["cost"]["total_inr"]


@pytest.mark.parametrize("name, args", [
    ("recommend_destinations", {"interests": ["beach"], "month": 12}),
    ("destination_info", {"destination": "Peru"}),
    ("search_flights", {"destination": "Dubai", "origin": "Chennai", "sort": "duration"}),
    ("search_hotels", {"destination": "France", "city": "Paris", "style": "Luxury"}),
    ("get_weather", {"destination": "Iceland", "month": 2}),
    ("compare_budget_styles", {"destination": "Vietnam", "days": 10, "travellers": 3, "budget_inr": 300000}),
    ("packing_list", {"destination": "Kenya", "month": 8}),
    ("convert_currency", {"amount": 50000, "from_currency": "INR", "to_currency": "Thailand"}),
])
def test_each_tool_runs(name, args):
    result = Toolbox().call_for_model(name, args)
    assert "error" not in result, result
    json.dumps(result)
