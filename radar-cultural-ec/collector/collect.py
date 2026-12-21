"""
Recolector gratuito para Radar Cultural Ecuador.
Lee fuentes RSS, WordPress REST API y HTML desde sources.json,
clasifica disciplina y tipo de oportunidad, fusiona con manual.json
y genera un feed.json estático listo para GitHub Pages o Musicantes.
"""
from __future__ import annotations

import argparse
import hashlib
import html as html_lib
import json
import re
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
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
    "Quito", "Guayaquil", "Cuenca", "Loja", "Ambato",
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


def fetch_source(source: dict[str, Any]) -> list[dict[str, Any]]:
    src_type = source.get("type")
    url = source["url"]
    raw = http_get_bytes(url)
    if src_type == "wp_json":
        posts = json.loads(raw.decode("utf-8"))
        items = parse_wp_json_items(posts if isinstance(posts, list) else [], source)
    elif src_type == "rss":
        items = parse_rss_items(raw, source)
    else:
        raise ValueError(f"Tipo de fuente no soportado: {src_type}")

    if source.get("filter_cultural"):
        items = [it for it in items if is_cultural_item(it)]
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
        for src in sources:
            section = src.get("section", "noticias")
            try:
                items = fetch_source(src)
                scraped.setdefault(section, []).extend(items)
                print(f"[OK] {src['id']}: {len(items)} items")
            except Exception as exc:
                print(f"[WARN] {src['id']} omitido ({exc})")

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
