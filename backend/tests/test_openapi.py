from app.core.config import settings
from app.db import seed_demo
from app.main import app


def test_openapi_has_tags_summaries_and_examples() -> None:
    spec = app.openapi()

    assert len(spec["paths"]) == 45
    assert len(spec["tags"]) == 10

    for path, path_item in spec["paths"].items():
        for method, operation in path_item.items():
            assert operation.get("tags"), f"{method} {path} tanpa tag"
            assert operation.get("summary"), f"{method} {path} tanpa ringkasan"
            assert not operation["summary"].startswith("Get "), f"{method} {path} ringkasan default"
            assert "500" in operation["responses"], f"{method} {path} tanpa 500"
            has_example = any(
                "example" in media or "examples" in media or "schema" in media
                for status_code, response in operation["responses"].items()
                if status_code.startswith("2")
                for media in response.get("content", {}).values()
            )
            assert has_example, f"{method} {path} tanpa skema/contoh respons sukses"

            for status_code, response in operation["responses"].items():
                if not (status_code.startswith("4") or status_code.startswith("5")):
                    continue
                media = response["content"]["application/json"]
                assert media["schema"]["$ref"] == "#/components/schemas/ErrorResponse"
                assert media["example"]["error"]["code"] in {
                    "http_400",
                    "http_401",
                    "http_403",
                    "http_404",
                    "http_409",
                    "http_413",
                    "validation_error",
                    "http_422",
                    "http_429",
                    "internal_error",
                    "http_503",
                }


def test_openapi_documents_error_codes_and_auth_schemes() -> None:
    spec = app.openapi()
    codes = {
        int(code)
        for path_item in spec["paths"].values()
        for operation in path_item.values()
        for code in operation["responses"]
        if code.startswith(("4", "5"))
    }
    assert {401, 403, 404, 409, 413, 422, 429, 500, 503}.issubset(codes)

    schemes = spec["components"]["securitySchemes"]
    assert {"HTTPBearer", "SimpulRefreshCookie", "SimpulCsrfHeader"}.issubset(schemes)
    assert spec["paths"]["/api/v1/health"]["get"]["security"] == []
    assert spec["paths"]["/api/v1/auth/refresh"]["post"]["security"] == [
        {"SimpulRefreshCookie": [], "SimpulCsrfHeader": []}
    ]
    assert spec["paths"]["/api/v1/auth/me"]["get"]["security"] == [{"HTTPBearer": []}]

    report_schema = spec["components"]["schemas"]["ReportQueueItemRead"]
    assert "id" in report_schema["properties"]
    assert "id" in report_schema["required"]


def test_seed_demo_rejects_non_development_env(monkeypatch) -> None:
    monkeypatch.setattr(settings, "app_env", "production")
    try:
        seed_demo.run_seed_demo()
    except RuntimeError as error:
        assert "APP_ENV=development" in str(error)
    else:
        raise AssertionError("seed_demo harus menolak APP_ENV=production")


def test_openapi_customisation_is_idempotent() -> None:
    spec = app.openapi()
    assert app.openapi() is spec
