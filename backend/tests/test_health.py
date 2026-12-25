from sqlalchemy.exc import OperationalError


def test_health_endpoint_uses_mysql_test_database(database_client) -> None:
    response = database_client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}
    assert response.headers["x-request-id"]


def test_simpul_status_endpoint(client) -> None:
    response = client.get("/api/v1/simpul/status")

    assert response.status_code == 200
    assert response.json() == {"module": "SIMPUL FT", "status": "fondasi"}


def test_openapi_includes_response_schema_examples(client) -> None:
    spec = client.get("/openapi.json").json()
    schemas = spec["components"]["schemas"]

    assert spec["info"]["title"] == "SIMPUL FT"
    assert "/api/v1/health" in spec["paths"]
    assert schemas["HealthResponse"]["examples"] == [{"status": "ok", "database": "ok"}]
    assert schemas["ModuleStatus"]["examples"] == [{"module": "SIMPUL FT", "status": "fondasi"}]
    assert schemas["ErrorResponse"]["examples"][0]["error"]["code"] == "http_503"
    assert (
        spec["paths"]["/api/v1/health"]["get"]["responses"]["503"]["content"]["application/json"][
            "schema"
        ]["$ref"]
        == "#/components/schemas/ErrorResponse"
    )


def test_health_returns_ok_when_database_is_available(client, application) -> None:
    from app.db.session import get_db

    application.dependency_overrides[get_db] = lambda: HealthySession()
    try:
        response = client.get("/api/v1/health")
    finally:
        application.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_returns_unavailable_without_leaking_database_error(client, application) -> None:
    from app.db.session import get_db

    application.dependency_overrides[get_db] = lambda: FailingSession()
    try:
        response = client.get("/api/v1/health")
    finally:
        application.dependency_overrides.pop(get_db, None)

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "http_503"
    assert "secret database detail" not in response.text


def test_unknown_route_returns_standard_error_response(client) -> None:
    response = client.get("/route-tidak-ada")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "http_404"
    assert response.headers["x-request-id"] == response.json()["error"]["request_id"]


def test_cors_preflight_allows_configured_origin(client) -> None:
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["access-control-allow-credentials"] == "true"


def test_cors_preflight_allows_loopback_ip_origin(client) -> None:
    response = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-csrf-token",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"
    assert response.headers["access-control-allow-credentials"] == "true"


class FailingSession:
    def execute(self, statement) -> None:
        raise OperationalError(statement, {}, Exception("secret database detail"))


class HealthySession:
    def execute(self, statement) -> None:
        return None
