"""
Recolector base (Cron / GitHub Actions) para alimentar Radar Cultural Ecuador.
Combina fuentes WordPress REST API (/wp-json/wp/v2/posts) con scraping HTML ligero.

Requisitos:
  pip install requests beautifulsoup4
"""
import hashlib
import json
import re
from datetime import datetime
import requests
from bs4 import BeautifulSoup

USER_AGENT = "MusicantesRadarCulturalBot/1.0 (+https://musicantes.ec)"


def clean_html(text: str) -> str:
    soup = BeautifulSoup(text or "", "html.parser")
    return re.sub(r"\s+", " ", soup.get_text(" ", strip=True)).strip()


def make_id(prefix: str, url: str) -> str:
    digest = hashlib.sha1(url.encode("utf-8")).hexdigest()[:10]
    return f"{prefix}-{digest}"


def fetch_wp_posts(base_url: str, source_name: str, per_page: int = 10) -> list[dict]:
    """Extrae noticias o convocatorias desde sitios WordPress con API REST activa."""
    endpoint = f"{base_url.rstrip('/')}/wp-json/wp/v2/posts?per_page={per_page}"
    resp = requests.get(endpoint, headers={"User-Agent": USER_AGENT}, timeout=20)
    resp.raise_for_status()
    items = []
    for post in resp.json():
        url = post.get("link", "")
        title = clean_html(post.get("title", {}).get("rendered", ""))
        excerpt = clean_html(post.get("excerpt", {}).get("rendered", ""))
        date_iso = (post.get("date") or "")[:10]
        if not title or not url:
            continue
        items.append({
            "id": make_id("wp", url),
            "titulo": title,
            "fuente": source_name,
            "disciplinas": ["general"],
            "ciudad": "Nacional",
            "fecha": date_iso,
            "resumen": excerpt[:240],
            "url_oficial": url,
        })
    return items


if __name__ == "__main__":
    # Ejemplo de ejecución segura generando un JSON listo para revisar o subir a Musicantes
    sample_output = {
        "version": int(datetime.now().timestamp()),
        "updatedAt": datetime.now().isoformat(),
        "source": "Musicantes Scraper Worker",
        "noticias": [],
    }
    print(json.dumps(sample_output, ensure_ascii=False, indent=2))
