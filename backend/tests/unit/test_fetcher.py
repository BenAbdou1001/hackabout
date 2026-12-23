import httpx
import pytest

from app.services.collect.fetcher import Fetcher, FetchError, NotAllowed


async def public(host: str, port: int) -> list[str]:
    return ["10.0.0.5"] if host == "interne.test" else ["93.184.216.34"]


def fetcher(handler) -> Fetcher:
    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    return Fetcher(client, delay=0, resolver=public)


def site(routes: dict[str, httpx.Response]):
    return lambda request: routes.get(request.url.path, httpx.Response(404))


async def test_robots_is_respected():
    f = fetcher(
        site(
            {
                "/robots.txt": httpx.Response(200, text="User-agent: *\nDisallow: /api/"),
                "/api/x": httpx.Response(200, text="non"),
                "/ok": httpx.Response(200, text="oui"),
            }
        )
    )
    assert (await f.get("https://a.test/ok")).text == "oui"
    with pytest.raises(NotAllowed):
        await f.get("https://a.test/api/x")


async def test_unavailable_robots_blocks_the_visit():
    with pytest.raises(FetchError):
        await fetcher(site({"/robots.txt": httpx.Response(503)})).get("https://a.test/")


@pytest.mark.parametrize("url", ["http://interne.test/", "file:///etc/passwd", "ftp://a.test/"])
async def test_internal_addresses_are_refused(url):
    with pytest.raises(NotAllowed):
        await fetcher(site({})).get(url)


async def test_redirect_to_internal_address_is_refused():
    f = fetcher(site({"/": httpx.Response(302, headers={"location": "http://interne.test/"})}))
    with pytest.raises(NotAllowed):
        await f.get("https://a.test/")


async def test_conditional_request():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.headers.get("if-none-match") == '"v1"':
            return httpx.Response(304)
        return httpx.Response(200 if request.url.path == "/" else 404, headers={"etag": '"v1"'})

    page = await fetcher(handler).get("https://a.test/")
    assert page.etag == '"v1"'
    assert (await fetcher(handler).get("https://a.test/", etag=page.etag)).not_modified
