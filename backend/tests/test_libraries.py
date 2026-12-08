"""`GET /libraries/symbols`: the symbol catalog served to any client."""

from app.api.libraries import CATALOG_PATH, load_catalog


def test_symbols_endpoint_serves_the_catalog_without_auth(client) -> None:
    response = client.get("/libraries/symbols")

    assert response.status_code == 200
    body = response.json()
    assert isinstance(body["sets"], list)
    assert len(body["sets"]) >= 5  # flowchart, UML, ER, clouds, basics, ...

    first = body["sets"][0]
    assert first["category"]
    assert len(first["symbols"]) > 0


def test_every_symbol_is_complete_and_uniquely_identified(client) -> None:
    sets = client.get("/libraries/symbols").json()["sets"]

    ids: set[str] = set()
    for section in sets:
        assert section["category"]
        assert section["symbols"], f"{section['category']} must not be empty"
        for symbol in section["symbols"]:
            assert symbol["id"] not in ids, f"duplicate id {symbol['id']}"
            ids.add(symbol["id"])
            assert symbol["name"]
            assert symbol["category"] == section["category"]
            assert symbol["tags"], f"{symbol['id']} needs search tags"
            # The preview/drop payload is a standalone 24x24 SVG document.
            assert symbol["svg"].startswith("<svg")
            assert 'viewBox="0 0 24 24"' in symbol["svg"]


def test_unknown_library_paths_are_404(client) -> None:
    assert client.get("/libraries").status_code == 404
    assert client.get("/libraries/nope").status_code == 404


def test_the_catalog_file_is_where_the_router_reads_it() -> None:
    """The exported JSON is committed next to the code that serves it."""
    assert CATALOG_PATH.is_file()
    assert load_catalog().sets
