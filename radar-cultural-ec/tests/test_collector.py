import sys
import unittest
from datetime import date
from pathlib import Path

COLLECTOR_DIR = Path(__file__).resolve().parents[1] / "collector"
sys.path.insert(0, str(COLLECTOR_DIR))

import collect  # noqa: E402


class CollectorTests(unittest.TestCase):
    def test_classify_disciplines_and_opportunity_type(self):
        self.assertEqual(
            collect.classify_disciplines("Convocatoria nacional de orquesta y composición musical"),
            ["musica"],
        )
        self.assertEqual(
            collect.classify_disciplines("Encuentro de danza contemporánea y teatro físico"),
            ["teatro", "danza"],
        )
        self.assertEqual(
            collect.classify_opportunity_type("Becas de doctorado en artes en Alemania"),
            "doctorado",
        )
        self.assertEqual(
            collect.classify_opportunity_type("Fondo concursable de fomento audiovisual"),
            "fondo_concursable",
        )

    def test_detect_city(self):
        self.assertEqual(collect.detect_city("Concierto en el Teatro Sucre de Quito"), "Quito")
        self.assertEqual(collect.detect_city("Bienal de arte en Cuenca"), "Cuenca")
        self.assertEqual(collect.detect_city("Convocatoria abierta", "Nacional"), "Nacional")

    def test_parse_wp_json_items(self):
        source = {
            "id": "ifci",
            "name": "IFCI Ecuador",
            "section": "oportunidades",
            "default_type": "fondo_concursable",
            "default_disciplines": ["general"],
            "default_city": "Todo el Ecuador",
            "default_alcance": "Nacional",
        }
        posts = [
            {
                "link": "https://www.creatividad.gob.ec/convocatoria-musica/",
                "title": {"rendered": "Fomento a la <strong>M&uacute;sica</strong> en Quito"},
                "excerpt": {"rendered": "<p>Beca para producci&oacute;n sonora.</p>"},
                "date": "2026-12-18T10:00:00",
            }
        ]
        items = collect.parse_wp_json_items(posts, source)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["titulo"], "Fomento a la Música en Quito")
        self.assertEqual(items[0]["disciplinas"], ["musica"])
        self.assertEqual(items[0]["ciudad"], "Quito")
        self.assertEqual(items[0]["tipo"], "beca")

    def test_parse_rss_items(self):
        xml_bytes = b"""<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <item>
              <title>Festival de Cine Independiente en Guayaquil</title>
              <link>https://example.ec/cine-gye</link>
              <description>Cortometrajes del litoral ecuatoriano.</description>
              <pubDate>Fri, 18 Dec 2026 12:00:00 +0000</pubDate>
            </item>
          </channel>
        </rss>"""
        source = {
            "id": "cce",
            "name": "CCE",
            "section": "noticias",
            "default_disciplines": ["general"],
            "default_city": "Nacional",
        }
        items = collect.parse_rss_items(xml_bytes, source)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["disciplinas"], ["cine"])
        self.assertEqual(items[0]["ciudad"], "Guayaquil")
        self.assertEqual(items[0]["fecha"], "2026-12-18")

    def test_merge_and_dedupe_filters_expired_and_prioritizes_manual(self):
        today = date(2026, 12, 20)
        manual = {
            "oportunidades": [
                {
                    "id": "manual-1",
                    "titulo": "Manual vigente",
                    "fecha_cierre": "2027-01-10",
                    "url_oficial": "https://example.ec/1",
                },
                {
                    "id": "manual-expired",
                    "titulo": "Manual vencida",
                    "fecha_cierre": "2026-12-15",
                    "url_oficial": "https://example.ec/old",
                },
            ],
            "agenda": [],
            "noticias": [],
            "servicios": [],
        }
        scraped = {
            "oportunidades": [
                {
                    "id": "scraped-dup",
                    "titulo": "Duplicado por URL",
                    "fecha_cierre": "2027-01-10",
                    "url_oficial": "https://example.ec/1/",
                },
                {
                    "id": "scraped-new",
                    "titulo": "Nueva beca",
                    "fecha_cierre": "2027-02-01",
                    "url_oficial": "https://example.ec/2",
                },
            ],
            "agenda": [],
            "noticias": [],
            "servicios": [],
        }
        feed = collect.merge_and_dedupe(manual, scraped, today=today)
        ids = [x["id"] for x in feed["oportunidades"]]
        self.assertEqual(ids, ["manual-1", "scraped-new"])


if __name__ == "__main__":
    unittest.main()
