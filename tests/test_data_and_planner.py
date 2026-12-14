from collections import Counter
from datetime import date, timedelta

import pytest

from tripfoundry import data, planner
from tripfoundry.fmt import inr, inr_short

COUNTRY_IDS = [c["country_id"] for c in data.countries()]
FUTURE = (date.today() + timedelta(days=60)).isoformat()


# --------------------------------------------------------------------------- dataset


def test_row_counts():
    assert data.summary() == {"countries": 40, "cities": 211, "hotels": 400, "attractions": 314, "flights": 1764}


def test_foreign_keys_resolve():
    for c in data.cities():
        assert data.country(c["country_id"]), c["city_id"]
    for table in ("hotels", "attractions"):
        for row in data.table(table):
            assert data.city(row["city_id"])["country_id"] == row["country_id"]
    for f in data.flights():
        assert data.country(f["country_id"]) and data.city(f["city_id"])
        assert f["origin_iata"] in data.ORIGINS


def test_every_country_has_ten_hotels_visa_and_weather():
    assert set(Counter(h["country_id"] for h in data.hotels()).values()) == {10}
    for cid in COUNTRY_IDS:
        assert data.visa(cid)
        city = data.primary_city(cid)
        assert len(data.climate(city["city_id"])) == 12


def test_typed_columns():
    japan = data.country("japan")
    assert isinstance(japan["best_months"], list) and all(isinstance(m, int) for m in japan["best_months"])
    assert isinstance(japan["tags"], list)
    assert isinstance(data.hotels()[0]["free_cancellation"], bool)
    assert isinstance(japan["emergency_number"], str)


def test_inr_formatting():
    assert inr(947860) == "₹9,47,860"
    assert inr(1234) == "₹1,234"
    assert inr(12345678) == "₹1,23,45,678"
    assert inr(-5000) == "-₹5,000"
    assert inr(None) == "₹0"
    assert inr_short(150000) == "₹1.5L"
    assert inr_short(44000) == "₹44K"
    assert inr_short(12000000) == "₹1.2Cr"
    assert inr_short(1000000) == "₹10L"


# --------------------------------------------------------------------------- planner


@pytest.mark.parametrize("country_id", COUNTRY_IDS)
def test_plan_every_country_every_style(country_id):
    totals = []
    for style in data.STYLES:
        for days in (1, 4, 9):
            plan = planner.build_plan(country_id, days=days, travellers=2, style=style, start_date=FUTURE)
            assert len(plan["itinerary"]) == days
            assert [d["day"] for d in plan["itinerary"]] == list(range(1, days + 1))
            assert sum(s["nights"] for s in plan["stays"]) == days - 1
            assert plan["cost"]["total_inr"] == sum(b["amount_inr"] for b in plan["cost"]["breakdown"])
            assert plan["flight"] is not None
            # Every day except the departure day has something to do.
            for d in plan["itinerary"][:-1]:
                assert any(s["kind"] in ("activity", "free") for s in d["slots"]), (country_id, style, d["day"])
            # No attraction is scheduled twice.
            titles = [s["title"] for d in plan["itinerary"] for s in d["slots"] if s["kind"] == "activity"]
            assert len(titles) == len(set(titles))
            if days == 4:
                totals.append(plan["cost"]["total_inr"])
    assert totals[0] < totals[1] < totals[2], (country_id, totals)


@pytest.mark.parametrize("country_id", COUNTRY_IDS)
def test_every_city_gets_at_least_two_days_and_no_departure_day_trips(country_id):
    for days in range(2, 15):
        plan = planner.build_plan(country_id, days=days, start_date=FUTURE)
        per_city = Counter(d["city"] for d in plan["itinerary"])
        assert min(per_city.values()) >= 2, (country_id, days, per_city)
        assert all(s["nights"] >= 1 for s in plan["stays"]), (country_id, days)
        last = plan["itinerary"][-1]["slots"]
        assert not any("day trip" in s["title"] for s in last), (country_id, days)


def test_plan_is_deterministic():
    a = planner.build_plan("japan", days=7, travellers=2, start_date=FUTURE)
    b = planner.build_plan("japan", days=7, travellers=2, start_date=FUTURE)
    assert a == b


def test_requested_city_comes_first():
    plan = planner.build_plan("japan", city_id="japan-kyoto", days=5, start_date=FUTURE)
    assert plan["route"][0] == "Kyoto"


def test_more_travellers_cost_more():
    two = planner.build_plan("thailand", days=5, travellers=2, start_date=FUTURE)["cost"]["total_inr"]
    four = planner.build_plan("thailand", days=5, travellers=4, start_date=FUTURE)["cost"]["total_inr"]
    assert four > two


def test_choose_style_respects_budget():
    est = {s: planner.estimate("japan", 6, 2, s)["total_inr"] for s in data.STYLES}
    assert planner.choose_style("japan", 6, 2, est["Standard"] + 1) == "Standard"
    assert planner.choose_style("japan", 6, 2, est["Luxury"] + 1) == "Luxury"
    assert planner.choose_style("japan", 6, 2, 1000) == "Budget"
    result = planner.compare_styles("japan", 6, 2, 1000)
    assert result["recommended_style"] is None and "over" in result["tips"][0]


def test_recommend_honours_month_interest_and_budget():
    picks = planner.recommend(["beach"], month=12, days=6, travellers=2, budget_inr=150000)
    assert len(picks) == 5
    assert all(p["estimate_total_inr"] <= 150000 * 1.3 for p in picks)
    assert all(12 in data.country(p["country_id"])["best_months"] for p in picks[:3])


def test_packing_uses_city_tags():
    leh = planner.packing_list("india", month=10, days=6, city_id="india-leh")
    items = {i["item"] for g in leh["groups"] for i in g["items"]}
    assert not any("Swimwear" in i for i in items)
    assert any("jacket" in i.lower() for i in items)


def test_best_time_lists_twelve_months():
    result = planner.best_time("iceland")
    assert len(result["months"]) == 12 and result["best_months"]
