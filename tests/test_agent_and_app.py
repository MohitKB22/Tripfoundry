"""Agent loop tests (Gemini is faked with real SDK response objects) and a Streamlit AppTest."""

from pathlib import Path

import pytest
from google.genai import errors, types

from tripfoundry import agent as agent_module
from tripfoundry.agent import MODEL_CANDIDATES, GeminiAgent, OfflineAgent, run_turn, system_prompt
from tripfoundry.tools import Toolbox


@pytest.fixture(autouse=True)
def _fresh_model_cache():
    for cache in (agent_module._working_model, agent_module._missing_models, agent_module._slow_until):
        cache.clear()
    yield
    for cache in (agent_module._working_model, agent_module._missing_models, agent_module._slow_until):
        cache.clear()


class FakeClock:
    """Stands in for time.monotonic; tests move it forward by hand."""

    def __init__(self, t=0.0):
        self.t = t

    def __call__(self):
        return self.t

APP = str(Path(__file__).resolve().parent.parent / "streamlit_app.py")


def _call(name, args, call_id):
    return types.GenerateContentResponse(candidates=[types.Candidate(content=types.Content(
        role="model", parts=[types.Part(function_call=types.FunctionCall(name=name, args=args, id=call_id))]))])


def _text(text):
    return types.GenerateContentResponse(candidates=[types.Candidate(content=types.Content(
        role="model", parts=[types.Part.from_text(text=text)]))])


def _not_found(model):
    return errors.ClientError(404, {"error": {"code": 404, "status": "NOT_FOUND",
                                              "message": f"models/{model} is not found for API version v1beta"}})


class FakeModels:
    def __init__(self, script, missing=(), listed=()):
        self.script = list(script)
        self.missing = set(missing)  # model names that answer 404
        self.listed = list(listed)   # what models.list() returns
        self.requests = []

    def generate_content(self, *, model, contents, config):
        self.requests.append({"model": model, "contents": list(contents), "config": config})
        if model in self.missing:
            raise _not_found(model)
        step = self.script.pop(0)
        if isinstance(step, Exception):
            raise step
        return step

    def list(self):
        return [types.Model(name=f"models/{n}", supported_actions=actions) for n, actions in self.listed]


class FakeClient:
    def __init__(self, script, missing=(), listed=()):
        self.models = FakeModels(script, missing, listed)


# --------------------------------------------------------------------------- Gemini loop


def test_gemini_tool_loop_runs_tools_and_returns_answer():
    client = FakeClient([
        _call("search_flights", {"destination": "Japan", "origin": "Mumbai"}, "c1"),
        _call("plan_trip", {"destination": "Japan", "days": 5, "budget_inr": 600000, "style": "auto"}, "c2"),
        _text("Here's your 5-day Japan plan."),
    ])
    steps = []
    result = run_turn("5 days in Japan under 6 lakh", [], gemini_client=client, model="test-model",
                      defaults={"origin": "BOM", "travellers": 2}, on_step=steps.append)
    assert result.mode == "gemini" and result.reply == "Here's your 5-day Japan plan."
    assert [s["tool"] for s in steps] == ["search_flights", "plan_trip"]
    assert result.plan and result.plan["days"] == 5 and result.plan["within_budget"]

    reqs = client.models.requests
    assert len(reqs) == 3 and reqs[0]["model"] == "test-model"
    tools = reqs[0]["config"].tools[0].function_declarations
    assert {t.name for t in tools} >= {"plan_trip", "search_flights", "recommend_destinations"}
    # Second request carries the model's call and our function response (role user, same id).
    second = reqs[1]["contents"]
    assert second[-2].role == "model" and second[-2].parts[0].function_call.name == "search_flights"
    fr = second[-1].parts[0].function_response
    assert second[-1].role == "user" and fr.name == "search_flights" and fr.id == "c1"
    assert fr.response["result"]["flights"]
    # The model sees the compact plan, not the full payload.
    plan_view = reqs[2]["contents"][-1].parts[0].function_response.response["result"]
    assert "days_outline" in plan_view and "itinerary" not in plan_view


def test_gemini_history_is_passed_as_turns():
    client = FakeClient([_text("Sure.")])
    history = [{"role": "user", "content": "plan japan"}, {"role": "assistant", "content": "Done."}]
    run_turn("thanks", history, gemini_client=client)
    contents = client.models.requests[0]["contents"]
    assert [c.role for c in contents] == ["user", "model", "user"]


def test_gemini_failure_falls_back_to_offline():
    client = FakeClient([RuntimeError("quota exceeded")])
    result = run_turn("plan 4 days in bali", [], gemini_client=client)
    assert result.mode == "offline" and "quota exceeded" in result.notice
    assert result.plan and result.plan["country"] == "Indonesia"


def test_gemini_stops_calling_tools_after_max_rounds():
    script = [_call("get_weather", {"destination": "Japan"}, f"c{i}") for i in range(6)] + [_text("Final.")]
    client = FakeClient(script)
    result = run_turn("weather?", [], gemini_client=client)
    assert result.reply == "Final."
    last_config = client.models.requests[-1]["config"]
    assert last_config.tool_config.function_calling_config.mode == "NONE"


def test_retired_model_name_falls_through_to_next_candidate():
    client = FakeClient([_text("Hi!")], missing={"old-model", MODEL_CANDIDATES[0]})
    result = run_turn("hello", [], gemini_client=client, model="old-model")
    assert result.mode == "gemini" and result.model == MODEL_CANDIDATES[1]
    assert [r["model"] for r in client.models.requests] == ["old-model", *MODEL_CANDIDATES[:2]]
    # The working model is remembered, so the next turn goes straight to it.
    client2 = FakeClient([_text("Again")])
    assert run_turn("hello", [], gemini_client=client2, model="old-model").model == MODEL_CANDIDATES[1]
    assert [r["model"] for r in client2.models.requests] == [MODEL_CANDIDATES[1]]


def test_discovers_a_model_when_all_known_names_are_gone():
    listed = [("gemini-9-flash-image", ["generateContent"]), ("gemini-9-flash-preview", ["generateContent"]),
              ("gemini-9-flash", ["generateContent", "countTokens"]), ("text-embedding-9", ["embedContent"])]
    client = FakeClient([_text("Found one")], missing=set(MODEL_CANDIDATES), listed=listed)
    result = run_turn("hello", [], gemini_client=client)
    assert result.mode == "gemini" and result.model == "gemini-9-flash"


def test_no_model_available_falls_back_to_offline():
    client = FakeClient([], missing=set(MODEL_CANDIDATES), listed=[])
    result = run_turn("plan 3 days in dubai", [], gemini_client=client)
    assert result.mode == "offline" and "No Gemini model available" in result.notice
    assert result.plan["country"] == "United Arab Emirates"


def test_gemini_client_has_a_request_timeout():
    agent = GeminiAgent("test-key")  # real SDK client; nothing is sent until a call is made
    assert agent_module.http_options().timeout == agent_module.REQUEST_TIMEOUT_S * 1000
    assert agent.client._api_client._http_options.timeout == agent_module.REQUEST_TIMEOUT_S * 1000


def test_slow_gemini_turn_falls_back_to_offline(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(agent_module, "_clock", clock)
    client = FakeClient([_call("get_weather", {"destination": "Bali"}, "c1"), _text("too late")])
    real_generate = client.models.generate_content

    def generate_slowly(**kwargs):
        clock.t += agent_module.TURN_BUDGET_S + 1  # the first round alone uses up the budget
        return real_generate(**kwargs)

    client.models.generate_content = generate_slowly
    result = run_turn("plan 4 days in bali", [], gemini_client=client)
    assert result.mode == "offline" and "TimeoutError" in result.notice
    assert len(client.models.requests) == 1
    assert result.plan and result.plan["country"] == "Indonesia"


def test_gemini_request_timeout_falls_back_to_offline():
    client = FakeClient([TimeoutError("read timed out")])
    result = run_turn("plan 3 days in dubai", [], gemini_client=client)
    assert result.mode == "offline" and "read timed out" in result.notice


def _busy():
    return errors.ServerError(503, {"error": {"code": 503, "status": "UNAVAILABLE",
                                              "message": "This model is currently experiencing high demand."}})


def _quota():
    return errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "quota"}})


def test_busy_model_fails_over_to_the_next_one():
    client = FakeClient([_busy(), _text("Hi from the backup!")])
    result = run_turn("hello", [], gemini_client=client)
    assert result.mode == "gemini" and result.reply == "Hi from the backup!"
    assert result.model == MODEL_CANDIDATES[1]
    assert [r["model"] for r in client.models.requests] == list(MODEL_CANDIDATES[:2])


def test_busy_model_stays_preferred_for_the_next_turn():
    run_turn("hello", [], gemini_client=FakeClient([_busy(), _text("backup")]))
    client = FakeClient([_text("newest is back")])
    result = run_turn("hello", [], gemini_client=client)
    assert result.model == MODEL_CANDIDATES[0]
    assert [r["model"] for r in client.models.requests] == [MODEL_CANDIDATES[0]]


def test_failover_mid_turn_keeps_the_tool_results():
    client = FakeClient([_call("get_weather", {"destination": "Bali"}, "c1"), _quota(), _text("Sunny in Bali.")])
    result = run_turn("weather in bali", [], gemini_client=client)
    assert result.mode == "gemini" and result.reply == "Sunny in Bali."
    retry = client.models.requests[-1]
    assert retry["model"] == MODEL_CANDIDATES[1] and len(retry["contents"]) == 3  # question, call, result


def test_missing_models_are_skipped_on_later_calls():
    client = FakeClient([_call("get_weather", {"destination": "Bali"}, "c1"), _text("Done.")],
                        missing={MODEL_CANDIDATES[0]})
    run_turn("weather in bali", [], gemini_client=client)
    assert [r["model"] for r in client.models.requests] == [MODEL_CANDIDATES[0], *[MODEL_CANDIDATES[1]] * 2]


def test_all_models_busy_falls_back_to_offline_with_the_api_error():
    client = FakeClient([_busy() for _ in MODEL_CANDIDATES], listed=[])
    result = run_turn("plan 3 days in dubai", [], gemini_client=client)
    assert result.mode == "offline" and "503" in result.notice and "high demand" in result.notice
    assert [r["model"] for r in client.models.requests] == list(MODEL_CANDIDATES)
    assert result.plan["country"] == "United Arab Emirates"


def test_model_tries_are_capped():
    listed = [(f"gemini-x{i}-flash", ["generateContent"]) for i in range(10)]
    client = FakeClient([_busy() for _ in range(20)], listed=listed)
    result = run_turn("hello", [], gemini_client=client)
    assert result.mode == "offline" and len(client.models.requests) == agent_module.MAX_MODEL_TRIES


def _deadline():
    return errors.ServerError(504, {"error": {"code": 504, "status": "DEADLINE_EXCEEDED",
                                              "message": "Deadline expired before operation could complete."}})


def test_slow_model_fails_over_and_sits_out_later_turns(monkeypatch):
    monkeypatch.setattr(agent_module, "_clock", FakeClock())
    client = FakeClient([_deadline(), _text("Answered in time")])
    result = run_turn("hello", [], gemini_client=client)
    assert result.mode == "gemini" and result.reply == "Answered in time"
    assert result.model == MODEL_CANDIDATES[1]
    assert [r["model"] for r in client.models.requests] == list(MODEL_CANDIDATES[:2])
    client2 = FakeClient([_text("Straight to the fast one")])
    assert run_turn("hello", [], gemini_client=client2).model == MODEL_CANDIDATES[1]
    assert [r["model"] for r in client2.models.requests] == [MODEL_CANDIDATES[1]]


def test_slow_model_is_first_again_after_its_cooldown(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(agent_module, "_clock", clock)
    run_turn("hello", [], gemini_client=FakeClient([_deadline(), _text("backup")]))
    clock.t += agent_module.SLOW_COOLDOWN_S + 1
    client = FakeClient([_text("newest is quick again")])
    assert run_turn("hello", [], gemini_client=client).model == MODEL_CANDIDATES[0]
    assert [r["model"] for r in client.models.requests] == [MODEL_CANDIDATES[0]]


def test_slow_model_is_still_tried_last_when_nothing_else_answers(monkeypatch):
    monkeypatch.setattr(agent_module, "_clock", FakeClock())
    run_turn("hello", [], gemini_client=FakeClient([_deadline(), _text("backup")]))
    client = FakeClient([_busy(), _busy(), _busy(), _text("slow one answered")], listed=[])
    result = run_turn("hello", [], gemini_client=client)
    assert result.model == MODEL_CANDIDATES[0] and result.reply == "slow one answered"
    assert [r["model"] for r in client.models.requests] == [*MODEL_CANDIDATES[1:], MODEL_CANDIDATES[0]]
    assert MODEL_CANDIDATES[0] not in agent_module._slow_until  # answering clears its cooldown


def test_failover_stops_once_the_turn_budget_is_spent(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(agent_module, "_clock", clock)
    client = FakeClient([_deadline() for _ in MODEL_CANDIDATES], listed=[])
    real_generate = client.models.generate_content

    def generate_until_deadline(**kwargs):
        clock.t += agent_module.REQUEST_TIMEOUT_S  # each 504 arrives after the full request timeout
        return real_generate(**kwargs)

    client.models.generate_content = generate_until_deadline
    result = run_turn("plan 3 days in dubai", [], gemini_client=client)
    assert result.mode == "offline" and "no answer within" in result.notice
    assert len(client.models.requests) == 3  # 45 s, 90 s, 135 s: no fourth try past 100 s
    assert result.plan["country"] == "United Arab Emirates"


def test_other_api_errors_are_not_treated_as_missing_models():
    denied = errors.ClientError(403, {"error": {"code": 403, "status": "PERMISSION_DENIED", "message": "denied"}})
    client = FakeClient([denied])
    result = run_turn("hello", [], gemini_client=client)
    assert result.mode == "offline" and "403" in result.notice
    assert len(client.models.requests) == 1


def test_real_client_uses_v1beta():
    agent = GeminiAgent("test-key")
    assert agent.client._api_client._http_options.api_version == "v1beta"


def test_system_prompt_mentions_plan_on_screen():
    box = Toolbox()
    plan = box.call("plan_trip", {"destination": "Japan", "days": 5})
    prompt = system_prompt({"origin": "DEL", "travellers": 2}, plan)
    assert "Plan currently on screen" in prompt and "Japan" in prompt and "New Delhi" in prompt


# --------------------------------------------------------------------------- offline agent


def _chat(messages, defaults=None):
    history, plan, results = [], None, []
    for msg in messages:
        r = run_turn(msg, history, defaults=defaults or {"origin": "DEL", "travellers": 2}, current_plan=plan)
        plan = r.plan or plan
        history += [{"role": "user", "content": msg}, {"role": "assistant", "content": r.reply}]
        results.append((r, plan))
    return results


def test_offline_conversation_with_follow_ups():
    res = _chat(["Plan 7 days in Japan for 2 from Mumbai", "make it cheaper", "make it 5 days",
                 "what's the weather like?", "do I need a visa?"])
    first, cheaper, shorter, weather, visa = res
    assert first[1]["days"] == 7 and first[1]["origin"] == "BOM" and first[1]["style"] == "Standard"
    assert cheaper[1]["style"] == "Budget" and cheaper[1]["cost"]["total_inr"] < first[1]["cost"]["total_inr"]
    assert shorter[1]["days"] == 5 and shorter[1]["style"] == "Budget"
    assert weather[0].trace[0]["tool"] == "get_weather" and "Tokyo" in weather[0].reply
    assert visa[0].trace[0]["tool"] == "destination_info" and "e-Visa" in visa[0].reply


def test_offline_already_cheapest_and_unknown_place():
    res = _chat(["plan 5 days in japan, budget style", "make it cheaper", "plan a trip to atlantis"])
    assert "already the cheapest" in res[1][0].reply and not res[1][0].trace
    assert "Atlantis" in res[2][0].reply and not res[2][0].trace
    assert res[2][1]["country"] == "Japan"  # the plan on screen is untouched


@pytest.mark.parametrize("message, tool", [
    ("where should i go in december for beaches under 1.5 lakh", "recommend_destinations"),
    ("japan vs south korea", "compare_budget_styles"),
    ("packing list for ladakh in october", "packing_list"),
    ("how much is ₹50,000 in thailand?", "convert_currency"),
    ("cheap flights to dubai", "search_flights"),
    ("hotels in kyoto", "search_hotels"),
    ("budget for 10 days in vietnam for 3", "compare_budget_styles"),
])
def test_offline_intents_use_tools(message, tool):
    r = run_turn(message, [])
    assert tool in [s["tool"] for s in r.trace]
    assert all(s["ok"] for s in r.trace)
    assert len(r.reply) > 40


def test_offline_asks_for_destination_when_missing():
    reply = OfflineAgent().run([], "do I need a visa?", Toolbox(), {}, None)
    assert "Which destination" in reply


# --------------------------------------------------------------------------- Streamlit app


def test_streamlit_app_end_to_end(monkeypatch):
    from streamlit.testing.v1 import AppTest

    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    at = AppTest.from_file(APP, default_timeout=60).run()
    assert not at.exception
    at.button(key="suggest-0").click().run()
    assert not at.exception
    assert at.session_state.plan["country"] == "Japan"
    assert [t.label for t in at.tabs][:2] == ["📅 Itinerary", "🏨 Flight & stays"]
    at.chat_input[0].set_value("make it 4 days").run()
    assert not at.exception and at.session_state.plan["days"] == 4
    at.chat_input[0].set_value("japan vs south korea").run()
    assert not at.exception and len(at.session_state.messages) == 6
