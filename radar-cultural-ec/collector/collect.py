"""
Recolector gratuito para Radar Cultural Ecuador.
Lee fuentes RSS, WordPress REST API y HTML desde sources.json,
clasifica disciplina y tipo de oportunidad, fusiona con manual.json
y genera un feed.json estático listo para GitHub Pages o Musicantes.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import html as html_lib
import json
import os
import re
import unicodedata
import urllib.request
from urllib.parse import urlencode, urljoin
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

USER_AGENT = "MusicantesRadarCulturalBot/1.0 (+https://musicantes.ec)"

DISCIPLINE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "musica": (
        "musica", "musical", "sinfonica", "coro", "sonora", "sonoro",
        "concierto", "composicion", "conservatorio", "ibermusicas", "orquesta",
        "canto", "jazz", "rock", "banda", "partitura",
    ),
    "teatro": (
        "teatro", "escenica", "escenicas", "dramaturgia", "actuacion",
        "titere", "iberescena", "obra teatral", "artes vivas",
    ),
    "danza": (
        "danza", "ballet", "coreografia", "movimiento", "contemporanea",
        "folclor", "bailarin",
    ),
    "visuales": (
        "artes visuales", "pintura", "escultura", "grabado", "fotografia",
        "bienal", "galeria", "museo", "exposicion", "curaduria", "ilustracion",
    ),
    "cine": (
        "cine", "audiovisual", "cortometraje", "largometraje", "documental",
        "animacion", "film", "cinematografia",
    ),
    "literatura": (
        "literatura", "poesia", "novela", "cuento", "editorial", "libro",
        "escritura", "cronica", "ensayo",
    ),
}

OPPORTUNITY_TYPE_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("doctorado", ("doctorado", "phd", "doctoral")),
    ("maestria", ("maestria", "master", "posgrado", "cuarto nivel")),
    ("residencia", ("residencia", "estancia artistica")),
    ("beca", ("beca", "becas", "scholarship", "daad", "carolina", "fulbright")),
    ("fondo_concursable", ("fondo", "fomento", "concursable", "subvencion", "ayuda")),
)

ECUADOR_CITIES: tuple[str, ...] = (
    "Quito", "Guayaquil", "Samborondón", "Cuenca", "Loja", "Ambato",
    "Manta", "Portoviejo", "Riobamba", "Ibarra", "Esmeraldas",
)


def normalize_text(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value or "")
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", stripped.lower()).strip()


def clean_html(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", raw)
    text = html_lib.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def clean_html_paragraphs(raw: str) -> str:
    """Convierte HTML de artículo en texto limpio separado por párrafos."""
    if not raw:
        return ""
    text = re.sub(r"<(script|style|noscript)[^>]*>[\s\S]*?</\1>", " ", raw, flags=re.I)
    text = re.sub(r"</?(p|div|br|li|h[1-6]|blockquote)[^>]*>", "\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html_lib.unescape(text)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    paragraphs = [line for line in lines if line]
    return "\n\n".join(paragraphs)


def make_id(prefix: str, url: str) -> str:
    digest = hashlib.sha1((url or "").encode("utf-8")).hexdigest()[:10]
    return f"{prefix}-{digest}"


def classify_disciplines(text: str, defaults: list[str] | None = None) -> list[str]:
    norm = normalize_text(text)
    matched: list[str] = []
    for disc, keywords in DISCIPLINE_KEYWORDS.items():
        if any(kw in norm for kw in keywords):
            matched.append(disc)
    if matched:
        return matched
    return list(defaults) if defaults else ["general"]


def classify_opportunity_type(text: str, default_type: str = "fondo_concursable") -> str:
    norm = normalize_text(text)
    for opp_type, keywords in OPPORTUNITY_TYPE_KEYWORDS:
        if any(kw in norm for kw in keywords):
            return opp_type
    return default_type


def detect_city(text: str, default_city: str = "Nacional") -> str:
    norm = normalize_text(text)
    for city in ECUADOR_CITIES:
        if normalize_text(city) in norm:
            return city
    return default_city


def parse_iso_date(raw: str | None) -> str | None:
    if not raw:
        return None
    raw = raw.strip()
    m = re.match(r"^(\d{4}-\d{2}-\d{2})", raw)
    if m:
        return m.group(1)
    # RFC 2822 (RSS pubDate): e.g. "Fri, 18 Dec 2026 10:00:00 +0000"
    for fmt in ("%a, %d %b %Y %H:%M:%S %z", "%a, %d %b %Y %H:%M:%S %Z"):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def is_expired(fecha_cierre: str | None, today: date | None = None) -> bool:
    if not fecha_cierre:
        return False
    iso = parse_iso_date(fecha_cierre)
    if not iso:
        return False
    ref = today or date.today()
    return date.fromisoformat(iso) < ref


def http_get_bytes(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json, application/rss+xml, application/xml, text/html",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def http_post_bytes(url: str, form_data: dict[str, str], timeout: int = 20) -> bytes:
    encoded = urlencode(form_data).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=encoded,
        headers={
            "User-Agent": USER_AGENT,
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "Accept": "application/json, text/html",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def parse_wp_json_items(posts: list[dict[str, Any]], source: dict[str, Any]) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    section = source.get("section", "noticias")
    for post in posts:
        url = (post.get("link") or "").strip()
        title = clean_html((post.get("title") or {}).get("rendered", ""))
        excerpt = clean_html((post.get("excerpt") or {}).get("rendered", ""))
        full_content = clean_html_paragraphs((post.get("content") or {}).get("rendered", ""))
        if not title or not url:
            continue

        combined = f"{title} {excerpt}"
        date_iso = parse_iso_date(post.get("date")) or date.today().isoformat()
        item: dict[str, Any] = {
            "id": make_id(source["id"], url),
            "titulo": title,
            "disciplinas": classify_disciplines(combined, source.get("default_disciplines")),
            "ciudad": detect_city(combined, source.get("default_city", "Nacional")),
            "resumen": excerpt[:260] if excerpt else title,
            "url_oficial": url,
        }
        if full_content:
            item["contenido"] = full_content

        if section == "oportunidades":
            item["tipo"] = classify_opportunity_type(
                combined, source.get("default_type", "fondo_concursable")
            )
            item["institucion"] = source.get("name", "")
            item["alcance"] = source.get("default_alcance", "Nacional")
            item["destacado"] = False
        elif section == "agenda":
            item["institucion"] = source.get("name", "")
            item["fecha_inicio"] = date_iso
        else:
            item["fuente"] = source.get("name", "")
            item["fecha"] = date_iso

        items.append(item)
    return items


def _sanitize_xml_entities(xml_bytes: bytes) -> bytes:
    """Reemplaza entidades HTML nombradas no estándar en XML (ej. &nbsp;, &aacute;)."""
    xml_standard = {"amp", "lt", "gt", "quot", "apos"}
    text = xml_bytes.decode("utf-8", errors="replace")

    def replace_entity(match: re.Match[str]) -> str:
        name = match.group(1)
        if name in xml_standard:
            return match.group(0)
        resolved = html_lib.unescape(f"&{name};")
        return resolved if resolved != f"&{name};" else " "

    cleaned = re.sub(r"&([a-zA-Z][a-zA-Z0-9]+);", replace_entity, text)
    return cleaned.encode("utf-8")


def parse_rss_items(xml_bytes: bytes, source: dict[str, Any]) -> list[dict[str, Any]]:
    cleaned = _sanitize_xml_entities(xml_bytes.lstrip(b"\xef\xbb\xbf \t\r\n"))
    root = ET.fromstring(cleaned)
    section = source.get("section", "noticias")
    items: list[dict[str, Any]] = []

    # Soporta RSS 2.0 (<item>) y Atom (<entry>)
    entries = root.findall(".//item")
    is_atom = False
    if not entries:
        entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")
        is_atom = True

    for entry in entries[:15]:
        if is_atom:
            ns = "{http://www.w3.org/2005/Atom}"
            title = clean_html(entry.findtext(f"{ns}title") or "")
            link_el = entry.find(f"{ns}link")
            url = (link_el.attrib.get("href") if link_el is not None else "") or ""
            summary = clean_html(
                entry.findtext(f"{ns}summary") or entry.findtext(f"{ns}content") or ""
            )
            raw_date = entry.findtext(f"{ns}updated") or entry.findtext(f"{ns}published")
        else:
            title = clean_html(entry.findtext("title") or "")
            url = (entry.findtext("link") or "").strip()
            raw_desc = entry.findtext("description") or ""
            raw_encoded = entry.findtext("{http://purl.org/rss/1.0/modules/content/}encoded") or ""
            summary = clean_html(raw_desc)
            full_content = clean_html_paragraphs(raw_encoded or raw_desc)
            raw_date = entry.findtext("pubDate")

        if not title or not url:
            continue

        combined = f"{title} {summary}"
        date_iso = parse_iso_date(raw_date) or date.today().isoformat()
        item: dict[str, Any] = {
            "id": make_id(source["id"], url),
            "titulo": title,
            "disciplinas": classify_disciplines(combined, source.get("default_disciplines")),
            "ciudad": detect_city(combined, source.get("default_city", "Nacional")),
            "resumen": summary[:260] if summary else title,
            "url_oficial": url,
        }
        if full_content:
            item["contenido"] = full_content

        if section == "oportunidades":
            item["tipo"] = classify_opportunity_type(
                combined, source.get("default_type", "fondo_concursable")
            )
            item["institucion"] = source.get("name", "")
            item["alcance"] = source.get("default_alcance", "Nacional")
            item["destacado"] = False
        elif section == "agenda":
            item["institucion"] = source.get("name", "")
            item["fecha_inicio"] = date_iso
        else:
            item["fuente"] = source.get("name", "")
            item["fecha"] = date_iso

        items.append(item)
    return items


CULTURAL_NEWS_RE = re.compile(
    r"\b("
    r"cultura|cultural|arte|artes|artista|artistas|museo|museos|teatro|teatral|"
    r"m[uú]sica|musical|orquesta|sinf[oó]nica|filarm[oó]nica|concierto|conciertos|"
    r"danza|ballet|coreograf[ií]a|cine|pel[ií]cula|documental|cortometraje|festival|"
    r"literatura|libro|libros|feria del libro|poes[ií]a|novela|cuento|escritor|escritora|"
    r"exposici[oó]n|muestra|galer[ií]a|pintura|escultura|patrimonio|bienal|"
    r"[oó]pera|zarzuela|conservatorio|editorial|artesan[ií]a|cer[aá]mica|patrimonial"
    r")\b",
    re.IGNORECASE,
)


def is_cultural_item(item: dict[str, Any]) -> bool:
    text = f"{item.get('titulo', '')} {item.get('resumen', '')}"
    if CULTURAL_NEWS_RE.search(text):
        return True
    disciplines = item.get("disciplinas") or []
    return any(d != "general" for d in disciplines)


EVENT_ITEM_RE = re.compile(
    r"\b("
    r"clase\s+magistral|clases\s+magistrales|clases\s+de|taller|talleres|seminario|conversatorio|"
    r"charla|ciclo|festival|encuentro|concierto|funci[oó]n|exposici[oó]n|muestra|"
    r"foro|congreso|coloquio|jornada|evento|eventos|agenda|inauguraci[oó]n|clausura|"
    r"presentaci[oó]n|lanzamiento|estreno|proyecci[oó]n|recital|obra|espect[aá]culo|"
    r"inscripciones\s+abiertas|entrada\s+libre|te\s+invitamos|les\s+invitamos|invita\s+a"
    r")\b",
    re.IGNORECASE,
)

NON_EVENT_RE = re.compile(
    r"\b("
    r"p[eé]same|condolencias?|fallecimiento|deceso|en\s+paz\s+descanse|q\.?\s*e\.?\s*p\.?\s*d\.?|"
    r"nota\s+de\s+pesar|sentido\s+p[eé]same|acompa[ñn]amos\s+en\s+el\s+dolor|"
    r"lamentamos\s+(?:profundamente\s+)?el\s+(?:fallecimiento|sensible|deceso)|"
    r"vuela\s+alto|despedimos\s+con\s+dolor|"
    r"felicitaci[oó]n(?:es)?|felicidades|feliz\s+cumplea[ñn]os|feliz\s+d[ií]a|enhorabuena|"
    r"orgullo\s+(?:nacional|cultural|ecuatoriano)|saludamos\s+a|homenaje\s+p[oó]stumo|"
    r"gracias\s+por\s+(?:su\s+asistencia|acompa[ñn]arnos|dejar\s+sus\s+huellitas|participar)|"
    r"pasamos\s+las\s+mejores\s+vacaciones"
    r")\b",
    re.IGNORECASE,
)


def is_event_item(item: dict[str, Any]) -> bool:
    text = f"{item.get('titulo', '')} {item.get('resumen', '')} {item.get('contenido', '')}"
    if NON_EVENT_RE.search(text):
        return False
    return bool(EVENT_ITEM_RE.search(text))


class _OeiLinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[tuple[str, str]] = []
        self._in_a = False
        self._href = ""
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "a":
            self._in_a = True
            self._href = dict(attrs).get("href") or ""
            self._parts = []

    def handle_data(self, data: str) -> None:
        if self._in_a and data:
            self._parts.append(data.strip())

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self._in_a:
            text = re.sub(r"\s+", " ", " ".join(p for p in self._parts if p)).strip()
            if self._href and text:
                self.links.append((self._href, text))
            self._in_a = False


_OEI_DATE_RE = re.compile(
    r"^(\d{1,2})\s+(Ene|Feb|Mar|Abr|May|Jun|Jul|Ago|Sep|Oct|Nov|Dic)\.?\s+(\d{4})\b",
    re.IGNORECASE,
)
_SPANISH_MONTHS = {
    "ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6,
    "jul": 7, "ago": 8, "sep": 9, "oct": 10, "nov": 11, "dic": 12,
}


def parse_oei_html_items(raw_html: str, source: dict[str, Any]) -> list[dict[str, Any]]:
    parser = _OeiLinkParser()
    parser.feed(raw_html)
    section = source.get("section", "noticias")
    path_filter = source.get("path_filter", "/oficinas/ecuador/noticias/")
    seen_urls: set[str] = set()
    items: list[dict[str, Any]] = []

    for href, raw_text in parser.links:
        if path_filter not in href:
            continue
        url = href.strip()
        if url in seen_urls:
            continue
        seen_urls.add(url)

        clean_title = re.sub(r"^(Última hora|Screenshot)\s+", "", raw_text, flags=re.IGNORECASE).strip()
        parsed_date = None
        m = _OEI_DATE_RE.match(clean_title)
        if m:
            day, mon_str, year = int(m.group(1)), m.group(2).lower()[:3], int(m.group(3))
            mon = _SPANISH_MONTHS.get(mon_str)
            if mon:
                parsed_date = f"{year:04d}-{mon:02d}-{day:02d}"
            clean_title = clean_title[m.end():].strip(" ·-")

        if len(clean_title) < 12 or clean_title.lower().startswith("ver todas"):
            continue

        disciplines = classify_disciplines(clean_title, source.get("default_disciplines"))
        city = detect_city(clean_title, source.get("default_city", "Nacional"))
        item: dict[str, Any] = {
            "id": make_id(source["id"], url),
            "titulo": clean_title[:160],
            "institucion": source["name"],
            "disciplinas": disciplines,
            "ciudad": city,
            "resumen": f"{clean_title[:200]} — Publicado por {source['name']}.",
            "url_oficial": url,
        }
        if section == "oportunidades":
            item["tipo"] = classify_opportunity_type(
                clean_title, source.get("default_type", "fondo_concursable")
            )
            item["alcance"] = source.get("default_alcance", "Nacional")
            if parsed_date:
                item["fecha_cierre"] = parsed_date
        else:
            if parsed_date:
                item["fecha"] = parsed_date
        items.append(item)

    return items


def parse_html_events(raw_html: str, source: dict[str, Any]) -> list[dict[str, Any]]:
    base_url = source["url"]
    path_filter = source.get("path_filter", "/eventos/")
    exclude_paths = source.get("exclude_paths") or []
    max_items = source.get("max_items") or 8

    event_urls: list[str] = []
    seen: set[str] = set()
    for href in re.findall(r'href=["\']([^"\']+)["\']', raw_html, re.I):
        if path_filter not in href or "format=ical" in href:
            continue
        if any(ex in href for ex in exclude_paths):
            continue
        full_url = urljoin(base_url, href.strip())
        if full_url not in seen:
            seen.add(full_url)
            event_urls.append(full_url)
            if len(event_urls) >= max_items:
                break

    items: list[dict[str, Any]] = []
    for ev_url in event_urls:
        try:
            detail_html = http_get_bytes(ev_url, timeout=12).decode("utf-8", errors="ignore")
        except Exception:
            continue

        h1_match = re.search(r"<h1[^>]*>(.*?)</h1>", detail_html, re.S | re.I)
        title_match = re.search(r"<title[^>]*>(.*?)</title>", detail_html, re.S | re.I)
        raw_title = clean_html(h1_match.group(1)) if h1_match else ""
        if not raw_title and title_match:
            raw_title = clean_html(title_match.group(1))
        raw_title = re.sub(
            r"\s*(?:\||—|-)\s*(?:Teatro\s+S[aá]nchez\s+Aguilar|Casa\s+de\s+la\s+M[uú]sica(?:\s+Quito)?)\s*$",
            "",
            raw_title,
            flags=re.I,
        ).strip()
        if not raw_title or len(raw_title) < 3:
            continue

        desc_match = re.search(
            r'<meta[^>]+(?:name=["\']description["\']|property=["\']og:description["\'])[^>]+content=["\']([^"\']*)["\']',
            detail_html,
            re.I,
        )
        resumen = clean_html(desc_match.group(1)) if desc_match else ""
        if not resumen:
            resumen = f"Función y programación en cartelera de {source['name']}."

        disciplines = classify_disciplines(f"{raw_title} {resumen}", source.get("default_disciplines"))
        item: dict[str, Any] = {
            "id": make_id(source["id"], ev_url),
            "titulo": raw_title[:160],
            "institucion": source["name"],
            "disciplinas": disciplines,
            "ciudad": source.get("default_city", "Nacional"),
            "lugar": source.get("default_venue", source["name"]),
            "resumen": resumen[:240],
            "url_oficial": ev_url,
        }
        fecha_inicio = _extract_ig_date(resumen, None)
        if fecha_inicio:
            item["fecha_inicio"] = fecha_inicio
        items.append(item)
    return items


def _extract_event_jsonld(raw_html: str) -> dict[str, Any]:
    """Extrae el primer bloque JSON-LD de tipo Event encontrado en la página."""
    for match in re.finditer(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        raw_html,
        re.S | re.I,
    ):
        try:
            payload = json.loads(match.group(1).strip())
        except Exception:
            continue
        candidates = payload if isinstance(payload, list) else [payload]
        for node in candidates:
            if not isinstance(node, dict):
                continue
            node_type = node.get("@type")
            if node_type == "Event" or (isinstance(node_type, list) and "Event" in node_type):
                return node
    return {}


def parse_tribe_events(payload: dict[str, Any], source: dict[str, Any]) -> list[dict[str, Any]]:
    """Parsea la API REST de The Events Calendar (/wp-json/tribe/events/v1/events)."""
    events = payload.get("events") if isinstance(payload, dict) else None
    if not isinstance(events, list):
        return []
    items: list[dict[str, Any]] = []
    for ev in events:
        url = (ev.get("url") or "").strip()
        title = clean_html(ev.get("title") or "")
        if not title or not url:
            continue
        raw_desc = ev.get("description") or ev.get("excerpt") or ""
        resumen = clean_html(raw_desc)
        full_content = clean_html_paragraphs(raw_desc)
        start_iso = parse_iso_date(ev.get("start_date"))
        end_iso = parse_iso_date(ev.get("end_date"))
        venue_obj = ev.get("venue") if isinstance(ev.get("venue"), dict) else {}
        venue_name = clean_html(venue_obj.get("venue") or "") or source.get("default_venue", source["name"])
        combined = f"{title} {resumen}"
        item: dict[str, Any] = {
            "id": make_id(source["id"], url),
            "titulo": title[:160],
            "institucion": source["name"],
            "disciplinas": classify_disciplines(combined, source.get("default_disciplines")),
            "ciudad": detect_city(combined, source.get("default_city", "Nacional")),
            "lugar": venue_name,
            "resumen": (resumen[:260] if resumen else f"Programación cultural de {source['name']}."),
            "url_oficial": url,
        }
        if start_iso:
            item["fecha_inicio"] = start_iso
        if end_iso and end_iso != start_iso:
            item["fecha_cierre"] = end_iso
        if full_content:
            item["contenido"] = full_content
        items.append(item)
    return items


def parse_mec_events(
    posts: list[dict[str, Any]],
    source: dict[str, Any],
    today: date | None = None,
    fetch_detail: bool = True,
) -> list[dict[str, Any]]:
    """Parsea eventos de Modern Events Calendar (/wp-json/wp/v2/mec-events) enriqueciendo fechas desde JSON-LD."""
    ref_today = today or date.today()
    max_age_days = source.get("max_age_days")
    items = parse_wp_json_items(posts, source)
    enriched: list[dict[str, Any]] = []

    for item in items:
        ev_url = item.get("url_oficial") or ""
        start_iso = item.get("fecha_inicio")
        end_iso = None
        venue = source.get("default_venue", source["name"])

        if fetch_detail and ev_url:
            try:
                detail_html = http_get_bytes(ev_url, timeout=15).decode("utf-8", errors="ignore")
                ld = _extract_event_jsonld(detail_html)
                ld_start = parse_iso_date(ld.get("startDate"))
                ld_end = parse_iso_date(ld.get("endDate"))
                if ld_start:
                    start_iso = ld_start
                if ld_end:
                    end_iso = ld_end
                loc = ld.get("location")
                if isinstance(loc, dict):
                    loc_name = clean_html(loc.get("name") or "")
                    if loc_name:
                        venue = loc_name
            except Exception:
                pass

        if isinstance(max_age_days, int) and max_age_days >= 0:
            check_iso = end_iso or start_iso
            if check_iso:
                try:
                    if date.fromisoformat(check_iso) < ref_today - timedelta(days=max_age_days):
                        continue
                except ValueError:
                    pass

        if start_iso:
            item["fecha_inicio"] = start_iso
        if end_iso and end_iso != start_iso:
            item["fecha_cierre"] = end_iso
        item["lugar"] = venue
        enriched.append(item)

    return enriched


def parse_wp_page_agenda(pages: list[dict[str, Any]], source: dict[str, Any]) -> list[dict[str, Any]]:
    """Extrae la agenda cultural mensual publicada en una página WordPress (/wp-json/wp/v2/pages?slug=...)."""
    if not pages or not isinstance(pages, list):
        return []
    page = pages[0]
    raw_html = (page.get("content") or {}).get("rendered", "")
    page_url = source.get("public_url") or (page.get("link") or "").strip()
    if not raw_html or not page_url:
        return []

    heading_match = re.search(r"<h[1-3][^>]*>(.*?)</h[1-3]>", raw_html, re.S | re.I)
    heading = clean_html(heading_match.group(1)) if heading_match else ""
    page_title = clean_html((page.get("title") or {}).get("rendered", ""))
    title = heading or page_title or f"Agenda Cultural — {source['name']}"
    if source["name"].lower() not in title.lower():
        title = f"{title} — {source['name']}"

    full_content = clean_html_paragraphs(raw_html)
    resumen = clean_html(raw_html)[:260] or f"Programación cultural de {source['name']}."
    mod_iso = parse_iso_date(page.get("modified") or page.get("date"))

    pdf_match = re.search(r'href=["\'](https?://[^"\']+\.pdf)["\']', raw_html, re.I)
    if pdf_match and pdf_match.group(1) not in full_content:
        full_content = f"{full_content}\n\nPrograma descargable (PDF): {pdf_match.group(1)}".strip()

    item: dict[str, Any] = {
        "id": make_id(source["id"], f"{page_url}#{mod_iso or ''}"),
        "titulo": title[:160],
        "institucion": source["name"],
        "disciplinas": classify_disciplines(f"{title} {resumen}", source.get("default_disciplines")),
        "ciudad": source.get("default_city", "Nacional"),
        "lugar": source.get("default_venue", source["name"]),
        "resumen": resumen,
        "url_oficial": page_url,
    }
    if mod_iso:
        item["fecha_inicio"] = mod_iso
    if full_content:
        item["contenido"] = full_content
    return [item]


def parse_fomento_ifaic(payload: list[Any], source: dict[str, Any]) -> list[dict[str, Any]]:
    """Parsea la respuesta de lib/php/informacionPaginaConcursosDetalles.php del portal de Fomento Cultural."""
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], str):
        return []

    html = payload[1]
    base_url = source.get("public_base_url", "https://fomento.culturaypatrimonio.gob.ec/")
    blocks = re.split(r'<div class="citem\s+([^"]+)">', html)[1:]
    items: list[dict[str, Any]] = []

    for i in range(0, len(blocks) - 1, 2):
        cls = blocks[i].strip()
        body = blocks[i + 1]
        href_m = re.search(r'href=["\'](concursoDetalle\?hash=[^"\']+)["\']', body, re.I)
        badge_m = re.search(r'<div class="badge[^"]*">(.*?)</div>', body, re.S | re.I)
        h4_m = re.search(r'<h4[^>]*>(.*?)</h4>', body, re.S | re.I)
        p_m = re.search(r'<p class="text-primary[^"]*">(.*?)</p>', body, re.S | re.I)

        badge = clean_html(badge_m.group(1)) if badge_m else ""
        h4 = clean_html(h4_m.group(1)) if h4_m else ""
        title = clean_html(p_m.group(1)) if p_m else ""
        if not href_m or not title:
            continue
        if "cerrado" in cls.lower() or "cerrado" in badge.lower():
            continue
        if not badge:
            continue

        ev_url = urljoin(base_url, href_m.group(1).strip())
        combined = f"{title} {h4} {cls}"
        item: dict[str, Any] = {
            "id": make_id(source["id"], ev_url),
            "titulo": title[:160],
            "tipo": classify_opportunity_type(combined, source.get("default_type", "fondo_concursable")),
            "institucion": source["name"],
            "disciplinas": classify_disciplines(combined, source.get("default_disciplines")),
            "alcance": source.get("default_alcance", "Nacional"),
            "ciudad": source.get("default_city", "Todo el Ecuador"),
            "resumen": f"{h4} ({badge}) — {title}".strip()[:260],
            "url_oficial": ev_url,
            "destacado": False,
        }
        items.append(item)
    return items


_SPANISH_MONTHS_FULL = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6,
    "julio": 7, "agosto": 8, "septiembre": 9, "setiembre": 9, "octubre": 10,
    "noviembre": 11, "diciembre": 12,
    "ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6,
    "jul": 7, "ago": 8, "sep": 9, "oct": 10, "nov": 11, "dic": 12,
}

_IG_DATE_RE = re.compile(
    r"\b(\d{1,2})\s+de\s+("
    r"enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|"
    r"ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic"
    r")(?:\s+(?:de|del)\s+(\d{4}))?\b",
    re.IGNORECASE,
)

_IG_TIME_RE = re.compile(r"\b(\d{1,2})(?::(\d{2})|h(\d{2})?)\b(?:\s*(am|pm))?", re.IGNORECASE)


def _extract_ig_date(text: str, fallback_iso: str | None, ref_today: date | None = None) -> str | None:
    m = _IG_DATE_RE.search(text or "")
    if m:
        day = int(m.group(1))
        mon = _SPANISH_MONTHS_FULL.get(m.group(2).lower())
        if mon and 1 <= day <= 31:
            today = ref_today or date.today()
            if m.group(3):
                year = int(m.group(3))
            else:
                year = today.year
                if mon < today.month - 2:
                    year += 1
            try:
                return date(year, mon, day).isoformat()
            except ValueError:
                pass
    return fallback_iso


def _extract_ig_time(text: str) -> str | None:
    m = _IG_TIME_RE.search(text or "")
    if not m:
        return None
    hour = int(m.group(1))
    minute = int(m.group(2) or m.group(3) or "0")
    ampm = (m.group(4) or "").lower()
    if ampm == "pm" and hour < 12:
        hour += 12
    elif ampm == "am" and hour == 12:
        hour = 0
    if 0 <= hour <= 23 and 0 <= minute <= 59:
        return f"{hour:02d}:{minute:02d}"
    return None


def _build_social_event_item(
    *,
    source: dict[str, Any],
    url: str,
    text: str,
    inst_name: str,
    lugar: str,
    pub_iso: str | None,
    ref_today: date | None = None,
) -> dict[str, Any] | None:
    first_line = next((ln.strip() for ln in text.splitlines() if ln.strip()), "")
    clean_title = re.sub(r"#\S+", "", first_line).strip(" .·-|—")
    # Descarta posts vacíos o compuestos únicamente por emojis/símbolos sin palabras.
    if len(re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]", clean_title)) < 4:
        clean_title = re.sub(r"\s+", " ", re.sub(r"#\S+", "", text)).strip()[:120]
    if len(re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]", clean_title)) < 4:
        return None

    fecha_inicio = _extract_ig_date(text, pub_iso, ref_today=ref_today)
    hora = _extract_ig_time(text)
    combined = f"{clean_title} {text}"

    item: dict[str, Any] = {
        "id": make_id(source["id"], url),
        "titulo": clean_title[:160],
        "institucion": inst_name,
        "disciplinas": classify_disciplines(combined, source.get("default_disciplines")),
        "ciudad": detect_city(combined, source.get("default_city", "Nacional")),
        "lugar": lugar,
        "resumen": re.sub(r"\s+", " ", text).strip()[:260],
        "contenido": text,
        "url_oficial": url,
    }
    if fecha_inicio:
        item["fecha_inicio"] = fecha_inicio
    if hora:
        item["hora"] = hora
    return item


def parse_apify_instagram(
    posts: list[dict[str, Any]],
    source: dict[str, Any],
    ref_today: date | None = None,
) -> list[dict[str, Any]]:
    """Parsea items del dataset de Apify Instagram Scraper a eventos de agenda."""
    if not isinstance(posts, list):
        return []
    account_names = source.get("account_names") or {}
    items: list[dict[str, Any]] = []

    for post in posts:
        if not isinstance(post, dict):
            continue
        url = (post.get("url") or "").strip()
        caption = (post.get("caption") or "").strip()
        if not url or not caption:
            continue

        owner = (post.get("ownerUsername") or "").strip().lstrip("@")
        inst_name = account_names.get(owner.lower()) or source.get("name", f"Instagram @{owner}" if owner else "Instagram")
        lugar = f"Instagram @{owner}" if owner else source.get("default_venue", inst_name)
        item = _build_social_event_item(
            source=source,
            url=url,
            text=caption,
            inst_name=inst_name,
            lugar=lugar,
            pub_iso=parse_iso_date(post.get("timestamp")),
            ref_today=ref_today,
        )
        if item:
            items.append(item)
    return items


def parse_apify_facebook(
    posts: list[dict[str, Any]],
    source: dict[str, Any],
    ref_today: date | None = None,
) -> list[dict[str, Any]]:
    """Parsea items del dataset de Apify Facebook Posts Scraper a eventos de agenda."""
    if not isinstance(posts, list):
        return []
    account_names = source.get("account_names") or {}
    items: list[dict[str, Any]] = []

    for post in posts:
        if not isinstance(post, dict):
            continue
        url = (post.get("url") or post.get("topLevelUrl") or "").strip()
        text = (post.get("text") or "").strip()
        if not url or not text:
            continue

        page_name = (post.get("pageName") or "").strip()
        user_name = ((post.get("user") or {}).get("name") or "").strip() if isinstance(post.get("user"), dict) else ""
        inst_name = (
            account_names.get(page_name.lower())
            or user_name
            or source.get("name", page_name or "Facebook")
        )
        lugar = source.get("default_venue") or inst_name
        pub_iso = parse_iso_date(post.get("time"))
        item = _build_social_event_item(
            source=source,
            url=url,
            text=text,
            inst_name=inst_name,
            lugar=lugar,
            pub_iso=pub_iso,
            ref_today=ref_today,
        )
        if item:
            items.append(item)
    return items


def _fetch_apify_task_dataset(source: dict[str, Any]) -> list[dict[str, Any]]:
    token_env = source.get("token_env", "APIFY_TOKEN")
    token = os.environ.get(token_env, "").strip()
    if not token:
        return []
    task_id = source["task_id"]
    api_url = f"https://api.apify.com/v2/actor-tasks/{task_id}/runs/last/dataset/items?token={token}&status=SUCCEEDED"
    raw = http_get_bytes(api_url, timeout=25)
    posts = json.loads(raw.decode("utf-8"))
    return posts if isinstance(posts, list) else []


def fetch_source(source: dict[str, Any]) -> list[dict[str, Any]]:
    src_type = source.get("type")
    url = source.get("url", "")
    if src_type == "apify_instagram":
        items = parse_apify_instagram(_fetch_apify_task_dataset(source), source)
    elif src_type == "apify_facebook":
        items = parse_apify_facebook(_fetch_apify_task_dataset(source), source)
    elif src_type == "fomento_ifaic":
        raw = http_post_bytes(url, {"institucion": source.get("institucion_hash", "c4ca4238a0b923820dcc509a6f75849b")})
        payload = json.loads(raw.decode("utf-8"))
        items = parse_fomento_ifaic(payload if isinstance(payload, list) else [], source)
    else:
        raw = http_get_bytes(url)
        if src_type == "wp_json":
            posts = json.loads(raw.decode("utf-8"))
            items = parse_wp_json_items(posts if isinstance(posts, list) else [], source)
        elif src_type == "tribe_events":
            payload = json.loads(raw.decode("utf-8"))
            items = parse_tribe_events(payload if isinstance(payload, dict) else {}, source)
        elif src_type == "mec_events":
            posts = json.loads(raw.decode("utf-8"))
            items = parse_mec_events(posts if isinstance(posts, list) else [], source)
        elif src_type == "wp_page_agenda":
            pages = json.loads(raw.decode("utf-8"))
            items = parse_wp_page_agenda(pages if isinstance(pages, list) else [], source)
        elif src_type == "rss":
            items = parse_rss_items(raw, source)
        elif src_type == "oei_html":
            items = parse_oei_html_items(raw.decode("utf-8", errors="ignore"), source)
        elif src_type == "html_events":
            items = parse_html_events(raw.decode("utf-8", errors="ignore"), source)
        else:
            raise ValueError(f"Tipo de fuente no soportado: {src_type}")

    if source.get("filter_cultural"):
        items = [it for it in items if is_cultural_item(it)]
    if source.get("filter_events"):
        items = [it for it in items if is_event_item(it)]
    items = [
        it
        for it in items
        if "lorem ipsum" not in (it.get("titulo") or "").lower()
    ]
    max_items = source.get("max_items")
    if isinstance(max_items, int) and max_items > 0:
        items = items[:max_items]
    return items


def merge_and_dedupe(
    manual_data: dict[str, list[dict[str, Any]]],
    scraped_sections: dict[str, list[dict[str, Any]]],
    today: date | None = None,
) -> dict[str, Any]:
    ref_today = today or date.today()
    sections = ("oportunidades", "agenda", "noticias", "servicios")
    result: dict[str, Any] = {
        "version": int(datetime.now(timezone.utc).timestamp()),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "Musicantes Radar Cultural (Automatizado + Curaduría)",
    }

    for sec in sections:
        seen_ids: set[str] = set()
        seen_urls: set[str] = set()
        merged: list[dict[str, Any]] = []

        candidates = list(manual_data.get(sec, [])) + list(scraped_sections.get(sec, []))
        for item in candidates:
            item_id = item.get("id")
            url = (item.get("url_oficial") or "").strip().rstrip("/")
            if sec == "oportunidades" and is_expired(item.get("fecha_cierre"), ref_today):
                continue
            if item_id in seen_ids or (url and url in seen_urls):
                continue
            if item_id:
                seen_ids.add(item_id)
            if url:
                seen_urls.add(url)
            merged.append(item)

        result[sec] = merged

    return result


def _ics_escape(value: str) -> str:
    return (
        (value or "")
        .replace("\\", "\\\\")
        .replace("\r\n", " ")
        .replace("\n", " ")
        .replace(",", "\\,")
        .replace(";", "\\;")
    )


def build_ics_calendar(agenda_items: list[dict[str, Any]]) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Musicantes Ecuador//Radar Cultural EC//ES",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:Radar Cultural Ecuador — Musicantes",
        "X-WR-TIMEZONE:America/Guayaquil",
    ]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    for ev in agenda_items:
        start_raw = (ev.get("fecha_inicio") or "").strip()
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", start_raw):
            continue
        end_raw = (ev.get("fecha_cierre") or start_raw).strip()
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", end_raw) or end_raw < start_raw:
            end_raw = start_raw

        start_dt = date.fromisoformat(start_raw)
        end_exclusive = date.fromisoformat(end_raw) + timedelta(days=1)

        uid_seed = str(ev.get("id") or ev.get("titulo") or start_raw)
        uid = f"{hashlib.sha1(uid_seed.encode('utf-8')).hexdigest()[:16]}@musicantesec.com"
        summary = _ics_escape(ev.get("titulo") or "Evento cultural")
        location = _ics_escape(
            " · ".join(p for p in [ev.get("lugar"), ev.get("ciudad")] if p)
        )
        desc_parts = [
            ev.get("institucion") or "",
            ev.get("hora") or "",
            ev.get("precio") or "",
            ev.get("resumen") or "",
            ev.get("url_oficial") or "",
        ]
        description = _ics_escape(" | ".join(p for p in desc_parts if p))

        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{uid}",
                f"DTSTAMP:{stamp}",
                f"DTSTART;VALUE=DATE:{start_dt.strftime('%Y%m%d')}",
                f"DTEND;VALUE=DATE:{end_exclusive.strftime('%Y%m%d')}",
                f"SUMMARY:{summary}",
                *( [f"LOCATION:{location}"] if location else [] ),
                *( [f"DESCRIPTION:{description}"] if description else [] ),
                *( [f"URL:{ev['url_oficial']}"] if ev.get("url_oficial") else [] ),
                "END:VEVENT",
            ]
        )

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def run_collection(
    sources_path: Path,
    manual_path: Path,
    output_path: Path,
    dry_run: bool = False,
) -> dict[str, Any]:
    sources = json.loads(sources_path.read_text(encoding="utf-8"))
    manual_data = json.loads(manual_path.read_text(encoding="utf-8"))
    scraped: dict[str, list[dict[str, Any]]] = {
        "oportunidades": [],
        "agenda": [],
        "noticias": [],
        "servicios": [],
    }

    if not dry_run:
        def _collect_one(src: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]], Exception | None]:
            try:
                return src, fetch_source(src), None
            except Exception as exc:
                return src, [], exc

        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = [pool.submit(_collect_one, src) for src in sources]
            results_by_id: dict[str, list[dict[str, Any]]] = {}
            for fut in as_completed(futures):
                src, items, err = fut.result()
                if err is not None:
                    print(f"[WARN] {src['id']} omitido ({err})")
                else:
                    results_by_id[src["id"]] = items
                    print(f"[OK] {src['id']}: {len(items)} items")

        for src in sources:
            section = src.get("section", "noticias")
            scraped.setdefault(section, []).extend(results_by_id.get(src["id"], []))

    feed = merge_and_dedupe(manual_data, scraped)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(feed, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    ics_path = output_path.parent / "agenda.ics"
    ics_path.write_text(build_ics_calendar(feed.get("agenda", [])), encoding="utf-8")
    return feed


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="Genera feed.json cultural para Ecuador.")
    parser.add_argument("--sources", type=Path, default=base_dir / "sources.json")
    parser.add_argument("--manual", type=Path, default=base_dir / "manual.json")
    parser.add_argument("--output", type=Path, default=base_dir.parent / "data" / "feed.json")
    parser.add_argument("--dry-run", action="store_true", help="Solo combina manual.json sin consultar internet.")
    args = parser.parse_args()

    feed = run_collection(args.sources, args.manual, args.output, dry_run=args.dry_run)
    print(
        f"Feed generado en {args.output}: "
        f"{len(feed['oportunidades'])} oportunidades, "
        f"{len(feed['agenda'])} agenda, "
        f"{len(feed['noticias'])} noticias, "
        f"{len(feed['servicios'])} servicios."
    )


if __name__ == "__main__":
    main()
